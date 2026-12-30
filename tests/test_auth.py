from app.extensions import db
from app.models import User
from app.services import email as email_service


def test_register_creates_customer_and_session(api):
    response = api.post("/auth/register", {"email": "New@Example.com", "password": "Passw0rd-123", "name": "New",
                                           "role": "admin", "is_active": False})
    assert response.status_code == 201
    user = response.get_json()["data"]["user"]
    assert user["email"] == "new@example.com"
    assert user["role"] == "customer"  # role in the request body is ignored
    assert "password_hash" not in user
    assert api.get("/auth/me").get_json()["data"]["user"]["email"] == "new@example.com"
    stored = User.query.filter_by(email="new@example.com").one()
    assert stored.password_hash != "Passw0rd-123" and stored.check_password("Passw0rd-123")


def test_register_validation_and_duplicates(api):
    weak = api.post("/auth/register", {"email": "a@example.com", "password": "short", "name": "A"})
    assert weak.status_code == 422 and "password" in weak.get_json()["error"]["fields"]
    bad_email = api.post("/auth/register", {"email": "nope", "password": "Passw0rd-123", "name": "A"})
    assert "email" in bad_email.get_json()["error"]["fields"]
    assert api.register().status_code == 201
    api.logout()
    assert api.register().status_code == 409


def test_login_and_generic_failure_message(api):
    api.register()
    api.logout()
    wrong = api.login("shopper@example.com", "wrong-password1")
    unknown = api.login("nobody@example.com", "wrong-password1")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.get_json()["error"]["message"] == unknown.get_json()["error"]["message"]
    assert api.login("shopper@example.com", "Passw0rd-123").status_code == 200


def test_me_is_null_for_guests(api):
    assert api.get("/auth/me").get_json()["data"]["user"] is None


def test_logout_revokes_the_token(api):
    api.register()
    stolen = api.client.get_cookie("access_token_cookie", path="/api/").value
    assert api.logout().status_code == 200
    api.client.set_cookie("access_token_cookie", stolen, path="/api/")
    assert api.get("/account/overview").status_code == 401


def test_refresh_issues_a_new_access_token(api):
    api.register()
    csrf = api.client.get_cookie("csrf_refresh_token").value
    api.client.delete_cookie("access_token_cookie", path="/api/")
    assert api.get("/account/overview").status_code == 401
    refreshed = api.post("/auth/refresh", headers={"X-CSRF-TOKEN": csrf}, csrf=False)
    assert refreshed.status_code == 200
    assert api.get("/account/overview").status_code == 200


def test_csrf_and_ajax_header_are_enforced(api):
    api.register()
    no_csrf = api.post("/auth/change-password", {"current_password": "x", "new_password": "y"}, csrf=False)
    assert no_csrf.status_code == 401 and no_csrf.get_json()["error"]["code"] == "csrf_failed"
    no_header = api.client.post("/api/v1/newsletter", json={"email": "a@example.com"})
    assert no_header.status_code == 400 and no_header.get_json()["error"]["code"] == "missing_header"


def test_change_password_signs_out_other_sessions(api, other):
    api.register()
    other.login("shopper@example.com", "Passw0rd-123")
    wrong = api.post("/auth/change-password", {"current_password": "nope", "new_password": "Brand-New-1"})
    assert wrong.status_code == 422
    assert api.post("/auth/change-password",
                    {"current_password": "Passw0rd-123", "new_password": "Brand-New-1"}).status_code == 200
    assert api.get("/account/overview").status_code == 200       # this device stays signed in
    assert other.get("/account/overview").status_code == 401     # the other one does not
    assert other.login("shopper@example.com", "Brand-New-1").status_code == 200


def test_password_reset_flow(api, monkeypatch):
    sent = {}
    monkeypatch.setattr(email_service, "send_password_reset", lambda user, token: sent.update(token=token))
    api.register()
    api.logout()
    unknown = api.post("/auth/forgot-password", {"email": "nobody@example.com"})
    known = api.post("/auth/forgot-password", {"email": "shopper@example.com"})
    assert unknown.status_code == known.status_code == 200
    assert unknown.get_json()["message"] == known.get_json()["message"]  # no account enumeration

    assert api.post("/auth/reset-password", {"token": "bogus", "password": "Another-Pass1"}).status_code == 400
    assert api.post("/auth/reset-password", {"token": sent["token"], "password": "Another-Pass1"}).status_code == 200
    assert api.post("/auth/reset-password", {"token": sent["token"], "password": "Third-Pass1"}).status_code == 400
    assert api.login("shopper@example.com", "Passw0rd-123").status_code == 401
    assert api.login("shopper@example.com", "Another-Pass1").status_code == 200


def test_disabled_account_cannot_sign_in_or_keep_a_session(api):
    api.register()
    user = User.query.one()
    user.is_active = False
    user.token_version += 1
    db.session.commit()
    assert api.get("/account/overview").status_code == 401
    assert api.login("shopper@example.com", "Passw0rd-123").status_code == 403
