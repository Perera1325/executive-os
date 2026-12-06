from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..crud import to_dict
from ..db import get_db
from ..deps import current_user, require
from ..models import AuditLog, User
from ..services import news
from ..services.dashboard import build_dashboard

router = APIRouter()


@router.get("/dashboard", tags=["dashboard"])
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.must_change_password:
        raise HTTPException(403, "Password change required")
    return build_dashboard(db, user)


@router.get("/news", tags=["news"])
def get_news(user: User = Depends(require("news", "r"))):
    return news.fetch_news()


@router.get("/audit", tags=["audit"])
def audit_log(limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
              action: str | None = Query(None, max_length=60), user_id: str | None = Query(None, max_length=32),
              user: User = Depends(require("audit", "r")), db: Session = Depends(get_db)):
    stmt = select(AuditLog).where(AuditLog.org_id == user.org_id)
    if action:
        stmt = stmt.where(AuditLog.action.like(f"{action}%"))
    if user_id:
        stmt = stmt.where(AuditLog.user_id == user_id)
    return [to_dict(a) for a in db.scalars(stmt.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset))]
