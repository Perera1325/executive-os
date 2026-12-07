import pyotp

from .conftest import PW, new_client, register


def test_register_login_logout_me():
    c = register()
    me = c.get("/api/v1/auth/me").json()
    assert me["role"] == "owner" and me["permissions"]["wealth"] == "rw"
    assert c.post("/api/v1/auth/logout").status_code == 204
    assert c.get("/api/v1/auth/me").status_code == 401
    r = c.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW})
    assert r.status_code == 200
    assert c.get("/api/v1/auth/me").status_code == 200


def test_weak_password_and_duplicate_email():
    c = new_client()
    r = c.post("/api/v1/auth/register", json={"email": "a@example.com", "password": "short1", "full_name": "A", "org_name": "O"})
    assert r.status_code == 422
    register("dup@example.com")
    r = new_client().post("/api/v1/auth/register", json={"email": "dup@example.com", "password": PW, "full_name": "A", "org_name": "O"})
    assert r.status_code == 409


def test_wrong_password_generic_and_lockout():
    register()
    c = new_client()
    for _ in range(5):
        r = c.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "wrong-password-1"})
        assert r.status_code == 401 and r.json()["detail"] == "Invalid credentials"
    # account is now locked, even the right password is refused
    assert c.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW}).status_code == 429
    # unknown user gets the same generic error
    assert c.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": PW}).status_code == 401


def test_csrf_header_required_for_state_changes():
    c = register()
    bare = new_client()
    bare.cookies.update(c.cookies)
    bare.headers.pop("X-Requested-With")
    assert bare.post("/api/v1/tasks", json={"title": "x"}).status_code == 403
    evil = new_client()
    evil.cookies.update(c.cookies)
    assert evil.post("/api/v1/tasks", json={"title": "x"}, headers={"Origin": "https://evil.example"}).status_code == 403
    assert c.post("/api/v1/tasks", json={"title": "x"}).status_code == 201


def test_session_cookie_flags():
    c = new_client()
    r = c.post("/api/v1/auth/register", json={"email": "f@example.com", "password": PW, "full_name": "F", "org_name": "O"})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie


def test_mfa_enrolment_and_login():
    c = register()
    setup = c.post("/api/v1/auth/mfa/setup").json()
    totp = pyotp.TOTP(setup["secret"])
    assert c.post("/api/v1/auth/mfa/enable", json={"code": "000000"}).status_code == 422
    assert c.post("/api/v1/auth/mfa/enable", json={"code": totp.now()}).status_code == 204
    c2 = new_client()
    r = c2.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW})
    assert r.status_code == 401 and r.json()["mfa_required"] is True
    assert c2.get("/api/v1/auth/me").status_code == 401  # no session without the second factor
    r = c2.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW, "mfa_code": "123456"})
    assert r.status_code == 401
    r = c2.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW, "mfa_code": totp.now()})
    assert r.status_code == 200 and c2.get("/api/v1/auth/me").status_code == 200


def test_mfa_secret_is_encrypted_at_rest():
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import User
    c = register()
    secret = c.post("/api/v1/auth/mfa/setup").json()["secret"]
    with SessionLocal() as db:
        stored = db.scalar(select(User.mfa_secret_enc))
    assert stored and secret not in stored


def test_password_change_revokes_other_sessions():
    a = register()
    b = new_client()
    b.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": PW})
    assert b.get("/api/v1/auth/me").status_code == 200
    assert a.post("/api/v1/auth/change-password", json={"current_password": PW, "new_password": PW + "new1"}).status_code == 204
    assert b.get("/api/v1/auth/me").status_code == 401
    assert a.get("/api/v1/auth/me").status_code == 200


def test_temporary_password_must_be_changed():
    from .conftest import add_user
    owner = register()
    owner.post("/api/v1/users", json={"email": "s@example.com", "full_name": "S", "role": "secretary", "temporary_password": PW})
    s = new_client()
    s.post("/api/v1/auth/login", json={"email": "s@example.com", "password": PW})
    assert s.get("/api/v1/tasks").status_code == 403
    assert s.get("/api/v1/dashboard").status_code == 403
    s.post("/api/v1/auth/change-password", json={"current_password": PW, "new_password": PW + "z"})
    assert s.get("/api/v1/tasks").status_code == 200
    _ = add_user


def test_database_url_is_normalised_for_psycopg3():
    from app.config import Settings

    assert Settings(database_url="postgresql://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="postgres://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="postgresql+psycopg://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
