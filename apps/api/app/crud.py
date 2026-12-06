"""Generic tenant-scoped CRUD router factory with RBAC, company scoping, reference checks and audit logging."""
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ValidationError
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .db import get_db
from .deps import accessible_company_ids, audit, require
from .models import Company, User


def to_dict(obj: Any) -> dict:
    out = {}
    for c in obj.__mapper__.column_attrs:
        v = getattr(obj, c.key)
        out[c.key] = float(v) if v.__class__.__name__ == "Decimal" else v
    return out


def check_company_access(db: Session, user: User, company_id: str | None, required: bool) -> None:
    if company_id is None:
        if required:
            raise HTTPException(422, "company_id is required")
        return
    company = db.get(Company, company_id)
    if not company or company.org_id != user.org_id:
        raise HTTPException(404, "Company not found")
    ids = accessible_company_ids(db, user)
    if ids is not None and company_id not in ids:
        raise HTTPException(404, "Company not found")  # 404, not 403: do not reveal existence


def check_refs(db: Session, user: User, data: dict, fks: dict[str, type], company_mode: str | None) -> None:
    if company_mode in ("required", "optional"):
        check_company_access(db, user, data.get("company_id"), company_mode == "required")
    for field, model in fks.items():
        ref_id = data.get(field)
        if ref_id is None:
            continue
        ref = db.get(model, ref_id)
        if not ref or ref.org_id != user.org_id:
            raise HTTPException(422, f"Unknown {field}")
        if company_mode == "required" and getattr(ref, "company_id", None) not in (None, data.get("company_id")):
            raise HTTPException(422, f"{field} belongs to a different company")


def make_router(*, path: str, tag: str, model: type, schema: type[BaseModel], resource: str,
                company_mode: str | None = None, fks: dict[str, type] | None = None,
                search: list[str] | None = None, order: str = "created_at", desc: bool = True,
                create_roles: tuple[str, ...] | None = None) -> APIRouter:
    """company_mode: None | 'required' | 'optional' | 'self' (the model is Company)."""
    router = APIRouter(prefix=path, tags=[tag])
    fks = fks or {}
    schema_fields = set(schema.model_fields)

    def scoped(stmt, db: Session, user: User):
        stmt = stmt.where(model.org_id == user.org_id)
        ids = accessible_company_ids(db, user)
        if ids is not None:
            if company_mode == "self":
                stmt = stmt.where(model.id.in_(ids))
            elif company_mode == "required":
                stmt = stmt.where(model.company_id.in_(ids))
            elif company_mode == "optional":
                stmt = stmt.where(or_(model.company_id.is_(None), model.company_id.in_(ids)))
        return stmt

    def get_or_404(db: Session, user: User, id_: str):
        obj = db.scalars(scoped(select(model).where(model.id == id_), db, user)).first()
        if not obj:
            raise HTTPException(404, "Not found")
        return obj

    @router.get("")
    def list_(request: Request, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
              q: str | None = Query(None, max_length=100), company_id: str | None = Query(None, max_length=32),
              user: User = Depends(require(resource, "r")), db: Session = Depends(get_db)):
        stmt = scoped(select(model), db, user)
        if q and search:
            stmt = stmt.where(or_(*[getattr(model, f).ilike(f"%{q}%") for f in search]))
        if company_id and company_mode in ("required", "optional"):
            stmt = stmt.where(model.company_id == company_id)
        col = getattr(model, order)
        stmt = stmt.order_by(col.desc() if desc else col.asc()).limit(limit).offset(offset)
        return [to_dict(o) for o in db.scalars(stmt)]

    @router.post("", status_code=201)
    def create(request: Request, body: schema, user: User = Depends(require(resource, "w")),  # type: ignore[valid-type]
               db: Session = Depends(get_db)):
        if create_roles and user.role not in create_roles:
            raise HTTPException(403, "You do not have permission to create this")
        data = body.model_dump()  # type: ignore[attr-defined]
        if company_mode != "self":
            check_refs(db, user, data, fks, company_mode)
        obj = model(org_id=user.org_id, **data)
        db.add(obj)
        db.flush()
        audit(db, user, f"{tag}.create", tag, obj.id, request=request)
        db.commit()
        return to_dict(obj)

    @router.get("/{id_}")
    def read(id_: str, user: User = Depends(require(resource, "r")), db: Session = Depends(get_db)):
        return to_dict(get_or_404(db, user, id_))

    @router.patch("/{id_}")
    def update(id_: str, request: Request, patch: dict = Body(...),
               user: User = Depends(require(resource, "w")), db: Session = Depends(get_db)):
        obj = get_or_404(db, user, id_)
        unknown = set(patch) - schema_fields
        if unknown:
            raise HTTPException(422, f"Unknown fields: {', '.join(sorted(unknown))}")
        merged = {k: getattr(obj, k) for k in schema_fields} | patch
        try:
            data = schema.model_validate(merged).model_dump()
        except ValidationError as e:
            raise HTTPException(422, e.errors(include_url=False, include_context=False, include_input=False)) from e
        if company_mode != "self":
            check_refs(db, user, data, fks, company_mode)
        for k in patch:
            setattr(obj, k, data[k])
        audit(db, user, f"{tag}.update", tag, obj.id, {"fields": sorted(patch)}, request)
        db.commit()
        return to_dict(obj)

    @router.delete("/{id_}", status_code=204)
    def delete(id_: str, request: Request, user: User = Depends(require(resource, "w")), db: Session = Depends(get_db)):
        obj = get_or_404(db, user, id_)
        audit(db, user, f"{tag}.delete", tag, obj.id, request=request)
        db.delete(obj)
        db.commit()

    return router
