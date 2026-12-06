from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuditLog, CompanyAccess, SessionRow, User
from .security import hash_token

COOKIE = "eos_session"
ROLES = ("owner", "secretary", "accountant", "admin")

# resource -> role -> "r" (read) or "rw". Missing role = no access.
ACCESS: dict[str, dict[str, str]] = {
    "schedule": {"owner": "rw", "secretary": "rw"},
    "wealth": {"owner": "rw", "accountant": "r"},
    "fd_rates": {"owner": "rw", "accountant": "rw", "secretary": "r", "admin": "r"},
    "tax": {"owner": "rw", "accountant": "rw"},
    "business": {"owner": "rw", "accountant": "rw", "secretary": "r"},
    "acquisition": {"owner": "rw", "accountant": "r", "secretary": "r"},
    "documents": {"owner": "rw", "secretary": "rw", "accountant": "rw"},
    "assistant": {"owner": "rw", "secretary": "rw", "accountant": "rw"},
    "users": {"owner": "rw", "admin": "rw"},
    "audit": {"owner": "r", "admin": "r"},
    "news": {"owner": "r", "secretary": "r", "accountant": "r", "admin": "r"},
    "markets": {"owner": "rw", "accountant": "r", "secretary": "r"},
}


def can(role: str, resource: str, mode: str) -> bool:
    grant = ACCESS.get(resource, {}).get(role, "")
    return mode in grant


def client_ip(request: Request) -> str | None:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()[:64]
    return request.client.host if request.client else None


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Not authenticated")
    sess = db.get(SessionRow, hash_token(token))
    now = datetime.now(UTC)
    if not sess or sess.revoked or sess.expires_at < now:
        raise HTTPException(401, "Session expired")
    user = db.get(User, sess.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Not authenticated")
    request.state.session_id = sess.id
    return user


def require(resource: str, mode: str = "r"):
    def dep(user: User = Depends(current_user)) -> User:
        if user.must_change_password:
            raise HTTPException(403, "Password change required")
        if not can(user.role, resource, mode):
            raise HTTPException(403, "You do not have permission for this resource")
        return user

    return dep


def accessible_company_ids(db: Session, user: User) -> set[str] | None:
    """None means every company in the organisation (owner)."""
    if user.role == "owner":
        return None
    return set(db.scalars(select(CompanyAccess.company_id).where(CompanyAccess.user_id == user.id)))


def audit(db: Session, user: User | None, action: str, resource: str | None = None,
          resource_id: str | None = None, detail: dict | None = None, request: Request | None = None,
          org_id: str | None = None) -> None:
    db.add(AuditLog(
        org_id=org_id or (user.org_id if user else None),
        user_id=user.id if user else None,
        action=action, resource=resource, resource_id=resource_id, detail=detail,
        ip=client_ip(request) if request else None,
    ))
