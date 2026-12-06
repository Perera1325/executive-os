from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import EmailStr, Field
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import audit, require
from ..models import Company, CompanyAccess, SessionRow, User
from ..schemas import Id, In, Str
from ..security import hash_password, password_problem

router = APIRouter(prefix="/users", tags=["users"])
AssignableRole = Literal["secretary", "accountant", "admin"]


class UserCreate(In):
    email: EmailStr
    full_name: Str
    role: AssignableRole
    temporary_password: Annotated[str, Field(min_length=1, max_length=128)]


class UserPatch(In):
    full_name: Str | None = None
    role: AssignableRole | None = None
    is_active: bool | None = None


class CompanyAccessIn(In):
    company_ids: list[Id]


def _view(u: User, db: Session) -> dict:
    ids = list(db.scalars(select(CompanyAccess.company_id).where(CompanyAccess.user_id == u.id)))
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role, "is_active": u.is_active,
            "mfa_enabled": u.mfa_enabled, "company_ids": ids}


def _target(db: Session, actor: User, user_id: str) -> User:
    t = db.get(User, user_id)
    if not t or t.org_id != actor.org_id:
        raise HTTPException(404, "Not found")
    if t.role == "owner" and actor.role != "owner":
        raise HTTPException(403, "Only the owner can change the owner")
    return t


@router.get("")
def list_users(user: User = Depends(require("users", "r")), db: Session = Depends(get_db)):
    return [_view(u, db) for u in db.scalars(select(User).where(User.org_id == user.org_id).order_by(User.created_at))]


@router.post("", status_code=201)
def create_user(body: UserCreate, request: Request, user: User = Depends(require("users", "w")),
                db: Session = Depends(get_db)):
    problem = password_problem(body.temporary_password)
    if problem:
        raise HTTPException(422, problem)
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    u = User(org_id=user.org_id, email=email, full_name=body.full_name, role=body.role,
             password_hash=hash_password(body.temporary_password), must_change_password=True)
    db.add(u)
    db.flush()
    audit(db, user, "users.create", "user", u.id, {"role": body.role}, request)
    db.commit()
    return _view(u, db)


@router.patch("/{user_id}")
def update_user(user_id: str, body: UserPatch, request: Request, user: User = Depends(require("users", "w")),
                db: Session = Depends(get_db)):
    t = _target(db, user, user_id)
    if t.id == user.id and (body.is_active is False or body.role):
        raise HTTPException(422, "You cannot change your own role or deactivate yourself")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(t, k, v)
    if body.is_active is False:
        db.execute(update(SessionRow).where(SessionRow.user_id == t.id).values(revoked=True))
    audit(db, user, "users.update", "user", t.id, body.model_dump(exclude_none=True), request)
    db.commit()
    return _view(t, db)


@router.put("/{user_id}/company-access")
def set_company_access(user_id: str, body: CompanyAccessIn, request: Request,
                       user: User = Depends(require("users", "w")), db: Session = Depends(get_db)):
    t = _target(db, user, user_id)
    for cid in body.company_ids:
        c = db.get(Company, cid)
        if not c or c.org_id != user.org_id:
            raise HTTPException(422, "Unknown company")
    db.execute(delete(CompanyAccess).where(CompanyAccess.user_id == t.id))
    for cid in set(body.company_ids):
        db.add(CompanyAccess(user_id=t.id, company_id=cid))
    audit(db, user, "users.company_access", "user", t.id, {"company_ids": body.company_ids}, request)
    db.commit()
    return _view(t, db)
