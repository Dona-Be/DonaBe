import logging

import pytest
from fastapi.testclient import TestClient as Client
from sqlalchemy import select

from src.api.frontend_paths import PASSWORD_ACCOUNT_PATH
from src.core.config import settings
from src.models.user import User
from tests.support.contacts import PHONE
from tests.support.world import CALLBACK, World, cookies_set_by

PASSWORD = "senha-de-teste"
SESSION = "/api/auth/me"


def password_account(world: World, email: str) -> Client:
    client = world.visitor()
    body = {"name": "Conta", "email": email, "password": PASSWORD}
    assert client.post("/api/auth/register", json=body).status_code == 201
    assert client.post("/api/profiles/manager", json={"phone": PHONE}).status_code == 201
    return client


def password_login(world: World, email: str) -> int:
    body = {"email": email, "password": PASSWORD}
    return world.visitor().post("/api/auth/login", json=body).status_code


def saved(world: World, email: str) -> list[object]:
    # whether a password is kept, and the session version
    query = select(User.hashed_password.is_not(None), User.session_version)
    with world.session() as db:
        return list(db.execute(query.where(User.email == email)).one())


@pytest.mark.parametrize(
    ("email", "hosted_domain"),
    [("ana@gmail.com", None), ("bia@example.org", "example.org")],
    ids=["gmail", "workspace"],
)
def test_google_takes_over_a_gmail_or_workspace_account(
    world: World, email: str, hosted_domain: str | None
) -> None:
    squatter = password_account(world, email)
    world.google.answer_next(email, "Dona", hosted_domain=hosted_domain)
    owner = world.visitor()
    response = owner.get(CALLBACK)
    assert [response.status_code, response.headers["location"]] == [307, settings.frontend_page()]
    assert "HttpOnly" in cookies_set_by(response)["access_token"]
    assert saved(world, email) == [False, 2]
    assert [squatter.get(SESSION).status_code, owner.get(SESSION).status_code] == [401, 200]
    assert password_login(world, email) == 401


def test_google_cannot_take_over_an_account_of_another_domain(
    world: World, caplog: pytest.LogCaptureFixture
) -> None:
    email = "caio@example.com"
    caio = password_account(world, email)
    world.google.answer_next(email, "Caio")
    with caplog.at_level(logging.WARNING):
        response = world.visitor().get(CALLBACK)
    refused = settings.frontend_page(PASSWORD_ACCOUNT_PATH)
    assert [response.status_code, response.headers["location"]] == [307, refused]
    assert cookies_set_by(response) == {}
    messages = [record.getMessage() for record in caplog.records]
    assert any("Google login refused: GoogleLoginRejectedError" in text for text in messages)
    assert saved(world, email) == [True, 1]
    assert [caio.get(SESSION).status_code, password_login(world, email)] == [200, 200]


def test_a_google_account_without_password_keeps_its_sessions(world: World) -> None:
    davi = world.manager("Davi", email="davi@gmail.com")
    world.login("Davi", email="davi@gmail.com")
    assert saved(world, "davi@gmail.com") == [False, 1]
    assert davi.get(SESSION).status_code == 200
