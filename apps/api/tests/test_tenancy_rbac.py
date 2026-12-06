from datetime import date

from .conftest import add_user, register

T = "/api/v1"


def test_cross_tenant_isolation_for_every_verb():
    a, b = register("a@example.com", "Org A"), register("b@example.com", "Org B")
    asset = a.post(f"{T}/assets", json={"category": "other", "name": "Secret gold", "value": 5_000_000}).json()
    assert b.get(f"{T}/assets").json() == []
    assert b.get(f"{T}/assets/{asset['id']}").status_code == 404
    assert b.patch(f"{T}/assets/{asset['id']}", json={"name": "pwned"}).status_code == 404
    assert b.delete(f"{T}/assets/{asset['id']}").status_code == 404
    assert b.get(f"{T}/wealth/summary").json()["total_assets"] == 0
    assert a.get(f"{T}/assets/{asset['id']}").json()["name"] == "Secret gold"


def test_mass_assignment_and_unknown_fields_rejected():
    a, b = register("a@example.com", "Org A"), register("b@example.com", "Org B")
    org_b = b.get(f"{T}/auth/me").json()["org_id"]
    r = a.post(f"{T}/tasks", json={"title": "x", "org_id": org_b})
    assert r.status_code == 422
    t = a.post(f"{T}/tasks", json={"title": "x"}).json()
    assert a.patch(f"{T}/tasks/{t['id']}", json={"org_id": org_b}).status_code == 422
    assert a.patch(f"{T}/tasks/{t['id']}", json={"id": "f" * 32}).status_code == 422


def test_cross_tenant_references_rejected():
    a, b = register("a@example.com", "Org A"), register("b@example.com", "Org B")
    co_a = a.post(f"{T}/companies", json={"name": "A Co"}).json()
    co_b = b.post(f"{T}/companies", json={"name": "B Co"}).json()
    party_b = b.post(f"{T}/parties", json={"company_id": co_b["id"], "kind": "customer", "name": "Cust"}).json()
    inv = {"company_id": co_a["id"], "number": "1", "direction": "receivable", "amount": 10, "issue_date": "2026-01-01"}
    assert a.post(f"{T}/invoices", json={**inv, "party_id": party_b["id"]}).status_code == 422
    # B cannot create records inside A's company
    assert b.post(f"{T}/invoices", json={**inv}).status_code == 404


def test_company_level_separation_between_accountants():
    owner = register()
    c1 = owner.post(f"{T}/companies", json={"name": "One"}).json()
    c2 = owner.post(f"{T}/companies", json={"name": "Two"}).json()
    for c in (c1, c2):
        owner.post(f"{T}/invoices", json={"company_id": c["id"], "number": c["name"], "direction": "receivable",
                                           "amount": 100, "issue_date": "2026-01-01"})
    acct = add_user(owner, "acct@example.com", "accountant")
    uid = next(u["id"] for u in owner.get(f"{T}/users").json() if u["role"] == "accountant")
    assert acct.get(f"{T}/invoices").json() == []  # no company access yet
    assert owner.put(f"{T}/users/{uid}/company-access", json={"company_ids": [c1["id"]]}).status_code == 200
    seen = acct.get(f"{T}/invoices").json()
    assert [i["number"] for i in seen] == ["One"]
    assert acct.get(f"{T}/companies").json()[0]["id"] == c1["id"] and len(acct.get(f"{T}/companies").json()) == 1
    assert acct.get(f"{T}/companies/{c2['id']}/summary").status_code == 404
    assert acct.post(f"{T}/invoices", json={"company_id": c2["id"], "number": "x", "direction": "payable",
                                              "amount": 1, "issue_date": "2026-01-01"}).status_code == 404
    assert acct.post(f"{T}/companies", json={"name": "Mine"}).status_code == 403  # only owner creates companies


def test_role_matrix():
    owner = register()
    sec = add_user(owner, "sec@example.com", "secretary")
    acct = add_user(owner, "acct@example.com", "accountant")
    adm = add_user(owner, "adm@example.com", "admin")
    # secretary: schedule yes, finance/tax no
    assert sec.post(f"{T}/tasks", json={"title": "call"}).status_code == 201
    assert sec.get(f"{T}/assets").status_code == 403
    assert sec.get(f"{T}/wealth/summary").status_code == 403
    assert sec.get(f"{T}/tax-records").status_code == 403
    assert sec.get(f"{T}/users").status_code == 403 and sec.get(f"{T}/audit").status_code == 403
    # accountant: wealth read-only, tax read/write, no schedule
    assert acct.get(f"{T}/wealth/summary").status_code == 200
    assert acct.post(f"{T}/assets", json={"category": "other", "name": "x", "value": 1}).status_code == 403
    assert acct.post(f"{T}/tax-records", json={"kind": "vat", "period": "2026-Q1", "amount": 10}).status_code == 201
    assert acct.get(f"{T}/tasks").status_code == 403
    # admin: manages users and reads audit, sees no financial or personal data
    assert adm.get(f"{T}/users").status_code == 200 and adm.get(f"{T}/audit").status_code == 200
    for path in ("assets", "tax-records", "tasks", "documents", "companies"):
        assert adm.get(f"{T}/{path}").status_code == 403, path
    dash = adm.get(f"{T}/dashboard").json()
    assert "wealth" not in dash and "schedule" not in dash and "tax" not in dash
    # admin cannot mint owners or touch the owner
    r = adm.post(f"{T}/users", json={"email": "x@example.com", "full_name": "X", "role": "owner", "temporary_password": "Abcdefghij12"})
    assert r.status_code == 422
    owner_id = owner.get(f"{T}/auth/me").json()["id"]
    assert adm.patch(f"{T}/users/{owner_id}", json={"is_active": False}).status_code == 403


def test_deactivated_user_loses_access_immediately():
    owner = register()
    sec = add_user(owner, "sec@example.com", "secretary")
    uid = next(u["id"] for u in owner.get(f"{T}/users").json() if u["role"] == "secretary")
    assert sec.get(f"{T}/tasks").status_code == 200
    owner.patch(f"{T}/users/{uid}", json={"is_active": False})
    assert sec.get(f"{T}/tasks").status_code == 401


def test_invoice_approval_owner_only_and_audit_trail():
    owner = register()
    co = owner.post(f"{T}/companies", json={"name": "Co"}).json()
    acct = add_user(owner, "acct@example.com", "accountant")
    uid = next(u["id"] for u in owner.get(f"{T}/users").json() if u["role"] == "accountant")
    owner.put(f"{T}/users/{uid}/company-access", json={"company_ids": [co["id"]]})
    inv = acct.post(f"{T}/invoices", json={"company_id": co["id"], "number": "9", "direction": "payable", "amount": 500,
                                            "issue_date": str(date.today()), "approval_status": "pending"}).json()
    assert acct.post(f"{T}/invoices/{inv['id']}/decision?decision=approve").status_code == 403
    assert owner.post(f"{T}/invoices/{inv['id']}/decision?decision=approve").json()["approval_status"] == "approved"
    actions = [a["action"] for a in owner.get(f"{T}/audit?limit=200").json()]
    assert "invoices.create" in actions and "invoices.approve" in actions and "auth.login" in actions
