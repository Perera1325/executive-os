from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import EmailStr, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..deps import ACCESS, COOKIE, audit, client_ip, current_user
from ..models import Organization, SessionRow, User
from ..schemas import In, Str
from ..security import (
    decrypt,
    encrypt,
    hash_password,
    hash_token,
    limiter,
    new_session_token,
    new_totp_secret,
    password_problem,
    verify_password,
    verify_totp,
)

router = APIRouter(prefix="/auth", tags=["auth"])
Password = Annotated[str, Field(min_length=1, max_length=128)]


class RegisterIn(In):
    email: EmailStr
    password: Password
    full_name: Str
    org_name: Str


class LoginIn(In):
    email: EmailStr
    password: Password
    mfa_code: Annotated[str, Field(max_length=10)] | None = None


class PasswordChangeIn(In):
    current_password: Password
    new_password: Password


class MfaCodeIn(In):
    code: Annotated[str, Field(max_length=10)]


class MfaDisableIn(In):
    password: Password
    code: Annotated[str, Field(max_length=10)]


class PrefsIn(In):
    theme: Literal["light", "dark", "system"] | None = None
    language: Literal["en", "si", "ta"] | None = None
    widgets: list[Literal["schedule", "reminders", "wealth", "maturities", "markets", "tax", "approvals",
                          "activity", "briefing"]] | None = None


def _start_session(db: Session, user: User, request: Request, response: Response) -> None:
    s = get_settings()
    token, hashed = new_session_token()
    db.add(SessionRow(id=hashed, user_id=user.id, expires_at=datetime.now(UTC) + timedelta(minutes=s.session_ttl_minutes),
                      ip=client_ip(request), user_agent=(request.headers.get("user-agent") or "")[:300]))
    response.set_cookie(COOKIE, token, httponly=True, secure=s.cookie_secure, samesite="lax",
                        max_age=s.session_ttl_minutes * 60, path="/")


def user_view(u: User) -> dict:
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role, "org_id": u.org_id,
            "mfa_enabled": u.mfa_enabled, "must_change_password": u.must_change_password,
            "preferences": u.preferences or {},
            "permissions": {res: roles[u.role] for res, roles in ACCESS.items() if u.role in roles}}


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if not get_settings().allow_registration:
        raise HTTPException(403, "Registration is disabled")
    if not limiter.check(f"register:{client_ip(request)}", get_settings().register_limit_per_hour, 3600):
        raise HTTPException(429, "Too many requests")
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(422, problem)
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    org = Organization(name=body.org_name)
    db.add(org)
    db.flush()
    user = User(org_id=org.id, email=email, full_name=body.full_name, password_hash=hash_password(body.password),
                role="owner")
    db.add(user)
    db.flush()
    _start_session(db, user, request, response)
    audit(db, user, "auth.register", "user", user.id, request=request)
    db.commit()
    return user_view(user)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    ip, email = client_ip(request), body.email.lower()
    if not limiter.check(f"login-ip:{ip}", 30, 300) or not limiter.check(f"login-email:{email}", 10, 300):
        raise HTTPException(429, "Too many attempts. Try again later.")
    user = db.scalar(select(User).where(User.email == email))
    now = datetime.now(UTC)
    if user and user.locked_until and user.locked_until > now:
        raise HTTPException(429, "Too many failed attempts. Try again later.")
    ok = verify_password(user.password_hash if user else None, body.password)
    if ok and user and not user.is_active:
        ok = False
    mfa_ok = True
    if ok and user and user.mfa_enabled:
        if not body.mfa_code:
            return JSONResponse({"mfa_required": True, "detail": "MFA code required"}, status_code=401)
        mfa_ok = verify_totp(decrypt(user.mfa_secret_enc or ""), body.mfa_code)
    if not (ok and mfa_ok) or not user:
        if user:
            user.failed_logins += 1
            if user.failed_logins >= 5:
                user.locked_until = now + timedelta(minutes=15)
                user.failed_logins = 0
            audit(db, user, "auth.login_failed", "user", user.id, {"mfa": ok and not mfa_ok}, request)
            db.commit()
        raise HTTPException(401, "Invalid credentials")
    user.failed_logins, user.locked_until = 0, None
    _start_session(db, user, request, response)
    audit(db, user, "auth.login", "user", user.id, request=request)
    db.commit()
    return user_view(user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    sess = db.get(SessionRow, request.state.session_id)
    if sess:
        sess.revoked = True
    audit(db, user, "auth.logout", "user", user.id, request=request)
    db.commit()
    response.delete_cookie(COOKIE, path="/")


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user_view(user)


@router.post("/change-password", status_code=204)
def change_password(body: PasswordChangeIn, request: Request, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    if not verify_password(user.password_hash, body.current_password):
        raise HTTPException(401, "Current password is incorrect")
    problem = password_problem(body.new_password)
    if problem:
        raise HTTPException(422, problem)
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    db.execute(update(SessionRow).where(SessionRow.user_id == user.id, SessionRow.id != request.state.session_id)
               .values(revoked=True))
    audit(db, user, "auth.password_changed", "user", user.id, request=request)
    db.commit()


@router.patch("/preferences")
def preferences(body: PrefsIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.preferences = {**(user.preferences or {}), **body.model_dump(exclude_none=True)}
    db.commit()
    return user_view(user)


@router.post("/mfa/setup")
def mfa_setup(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.mfa_enabled:
        raise HTTPException(409, "MFA is already enabled")
    secret = new_totp_secret()
    user.mfa_secret_enc = encrypt(secret)
    audit(db, user, "auth.mfa_setup_started", "user", user.id, request=request)
    db.commit()
    import pyotp
    return {"secret": secret, "otpauth_uri": pyotp.TOTP(secret).provisioning_uri(user.email, issuer_name="Executive OS")}


@router.post("/mfa/enable", status_code=204)
def mfa_enable(body: MfaCodeIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.mfa_secret_enc or user.mfa_enabled:
        raise HTTPException(409, "Start MFA setup first")
    if not verify_totp(decrypt(user.mfa_secret_enc), body.code):
        raise HTTPException(422, "Invalid code")
    user.mfa_enabled = True
    audit(db, user, "auth.mfa_enabled", "user", user.id, request=request)
    db.commit()


@router.post("/mfa/disable", status_code=204)
def mfa_disable(body: MfaDisableIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.mfa_enabled or not verify_password(user.password_hash, body.password) \
            or not verify_totp(decrypt(user.mfa_secret_enc or ""), body.code):
        raise HTTPException(401, "Invalid credentials")
    user.mfa_enabled, user.mfa_secret_enc = False, None
    audit(db, user, "auth.mfa_disabled", "user", user.id, request=request)
    db.commit()


def _unused(_: str = hash_token("")):  # keep import used for linters in case of future refactors
    return _
