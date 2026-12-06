"""Private document vault: validated uploads, role-based access, expiry tracking, download audit."""
import hashlib
import os
import re
import uuid
from datetime import date, timedelta
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..crud import check_company_access, to_dict
from ..db import get_db
from ..deps import accessible_company_ids, audit, require
from ..models import Document, User

router = APIRouter(prefix="/documents", tags=["documents"])

# extension -> (mime, magic-byte prefixes)
ALLOWED = {
    "pdf": ("application/pdf", (b"%PDF-",)),
    "png": ("image/png", (b"\x89PNG\r\n\x1a\n",)),
    "jpg": ("image/jpeg", (b"\xff\xd8\xff",)),
    "jpeg": ("image/jpeg", (b"\xff\xd8\xff",)),
    "docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", (b"PK\x03\x04",)),
    "xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", (b"PK\x03\x04",)),
}
CATEGORIES = {"contract", "financial_statement", "tax", "legal", "investment_report", "personal", "other"}
SHAREABLE_ROLES = {"owner", "secretary", "accountant"}


def storage_dir() -> Path:
    p = Path(get_settings().upload_dir)
    p.mkdir(parents=True, exist_ok=True)
    return p


def _visible(user: User, d: Document) -> bool:
    return user.role == "owner" or user.role in (d.allowed_roles or [])


def _safe_name(name: str) -> str:
    base = os.path.basename(name.replace("\\", "/"))
    return re.sub(r"[^\w.\- ]", "_", base)[:200] or "file"


@router.post("", status_code=201)
async def upload(request: Request, file: UploadFile = File(...), category: str = Form("other"),
                 tags: str | None = Form(None, max_length=300), company_id: str | None = Form(None, max_length=32),
                 expires_on: date | None = Form(None),
                 allowed_roles: str = Form("owner", max_length=100),
                 user: User = Depends(require("documents", "w")), db: Session = Depends(get_db)):
    s = get_settings()
    name = _safe_name(file.filename or "file")
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED:
        raise HTTPException(415, f"File type not allowed. Allowed: {', '.join(sorted(ALLOWED))}")
    if category not in CATEGORIES:
        raise HTTPException(422, "Unknown category")
    roles = {r.strip() for r in allowed_roles.split(",") if r.strip()} | {"owner"}
    if not roles <= SHAREABLE_ROLES:
        raise HTTPException(422, "allowed_roles may only contain owner, secretary, accountant")
    if user.role != "owner" and not roles <= {"owner", user.role}:
        raise HTTPException(403, "You can only share a document with your own role and the owner")
    check_company_access(db, user, company_id, False)

    limit = s.max_upload_mb * 1024 * 1024
    data = b""
    while chunk := await file.read(1024 * 1024):
        data += chunk
        if len(data) > limit:
            raise HTTPException(413, f"File exceeds {s.max_upload_mb} MB")
    mime, magics = ALLOWED[ext]
    if not data or not any(data.startswith(m) for m in magics):
        raise HTTPException(415, "File content does not match its extension")

    key = uuid.uuid4().hex
    (storage_dir() / key).write_bytes(data)
    doc = Document(org_id=user.org_id, company_id=company_id, name=name, category=category, tags=tags, mime=mime,
                   size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), storage_key=key,
                   allowed_roles=sorted(roles), expires_on=expires_on, uploaded_by=user.id)
    db.add(doc)
    db.flush()
    audit(db, user, "documents.upload", "documents", doc.id, {"category": category, "size": len(data)}, request)
    db.commit()
    return _view(doc)


def _view(d: Document) -> dict:
    v = to_dict(d)
    v.pop("storage_key", None)
    return v


@router.get("")
def list_documents(q: str | None = Query(None, max_length=100), category: str | None = Query(None, max_length=30),
                   expiring_within_days: int | None = Query(None, ge=1, le=3650),
                   limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                   user: User = Depends(require("documents", "r")), db: Session = Depends(get_db)):
    stmt = select(Document).where(Document.org_id == user.org_id)
    ids = accessible_company_ids(db, user)
    if ids is not None:
        stmt = stmt.where(or_(Document.company_id.is_(None), Document.company_id.in_(ids)))
    if q:
        stmt = stmt.where(or_(Document.name.ilike(f"%{q}%"), Document.tags.ilike(f"%{q}%")))
    if category:
        stmt = stmt.where(Document.category == category)
    if expiring_within_days:
        stmt = stmt.where(Document.expires_on.isnot(None),
                          Document.expires_on <= date.today() + timedelta(days=expiring_within_days))
    rows = db.scalars(stmt.order_by(Document.created_at.desc()).limit(limit).offset(offset)).all()
    return [_view(d) for d in rows if _visible(user, d)]  # role filter on the page of results


def _get(db: Session, user: User, doc_id: str) -> Document:
    d = db.get(Document, doc_id)
    ids = accessible_company_ids(db, user)
    if (not d or d.org_id != user.org_id or not _visible(user, d)
            or (d.company_id and ids is not None and d.company_id not in ids)):
        raise HTTPException(404, "Not found")
    return d


@router.get("/{doc_id}/download")
def download(doc_id: str, request: Request, user: User = Depends(require("documents", "r")),
             db: Session = Depends(get_db)):
    d = _get(db, user, doc_id)
    audit(db, user, "documents.download", "documents", d.id, request=request)
    db.commit()
    return FileResponse(storage_dir() / d.storage_key, media_type=d.mime, filename=d.name,
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
                                 "Content-Security-Policy": "sandbox"})


@router.delete("/{doc_id}", status_code=204)
def delete_document(doc_id: str, request: Request, user: User = Depends(require("documents", "w")),
                    db: Session = Depends(get_db)):
    d = _get(db, user, doc_id)
    if user.role != "owner" and d.uploaded_by != user.id:
        raise HTTPException(403, "Only the owner or the uploader can delete this document")
    (storage_dir() / d.storage_key).unlink(missing_ok=True)
    audit(db, user, "documents.delete", "documents", d.id, request=request)
    db.delete(d)
    db.commit()
