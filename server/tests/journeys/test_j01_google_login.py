import logging
from collections import Counter

import pytest
from authlib.integrations.base_client import OAuthError
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from src.api.frontend_paths import LOGIN_FAILED_PATH, LOGIN_PATH
from src.core.config import settings
from src.models.user import User
from tests.support.world import CALLBACK, PHONE, World, cookies_set_by, email_of, signup

LOGGED_OUT = [401, {"detail": "Você precisa entrar para continuar."}]
ANA = {"email": "ana@exemplo.com", "name": "Ana", "picture_url": None}
ANA_PENDING = {**ANA, **dict.fromkeys(["phone", "role", "postal_code", "preferred_causes"])}
FORGED = OAuthError(error="access_denied", description="forged\nINFO: fake line")


def session_of(client: TestClient) -> list[object]:
    response = client.get("/api/auth/me")
    return [response.status_code, response.json()]


@pytest.fixture(scope="module")
def joana(world: World) -> TestClient:
    return world.visitor()


@pytest.fixture(scope="module")
def ana_phone(world: World) -> TestClient:
    return world.visitor()


@pytest.fixture(scope="module")
def ana_laptop(world: World) -> TestClient:
    return world.visitor()


@pytest.fixture(scope="module")
def stranger(world: World) -> TestClient:
    return world.visitor()


def test_login_sends_the_browser_to_google(joana: TestClient) -> None:
    response = joana.get("/api/auth/login/google")
    assert response.status_code == 302
    location = response.headers["location"]
    assert location.startswith("https://accounts.google.com/")
    assert "redirect_uri=" + settings.frontend_page(CALLBACK) in location


@pytest.mark.parametrize(
    ("refusal", "logged"),
    [
        (FORGED, "access_denied: forged\\nINFO: fake line"),
        (None, "Google did not return a verified e-mail."),
    ],
)
def test_google_refusals_send_back_to_the_login(
    world: World,
    joana: TestClient,
    caplog: pytest.LogCaptureFixture,
    refusal: Exception | None,
    logged: str,
) -> None:
    if refusal is None:
        world.google.answer_next(email_of("Joana"), "Joana", verified=False)
    else:
        world.google.fail_next(refusal)
    with caplog.at_level(logging.WARNING):
        response = joana.get(CALLBACK)
    assert response.status_code == 307
    assert response.headers["location"] == settings.frontend_page(LOGIN_FAILED_PATH)
    assert cookies_set_by(response) == {}
    messages = [record.getMessage() for record in caplog.records]
    assert any(logged in message for message in messages if "Google login failed" in message)
    assert not any("\n" in message for message in messages)


def test_new_user_waits_for_a_role_after_the_callback(
    world: World, ana_phone: TestClient, ana_laptop: TestClient
) -> None:
    for device in (ana_phone, ana_laptop):
        world.google.answer_next("Ana@Exemplo.com", "Ana")
        response = device.get(CALLBACK)
        assert response.status_code == 307
        assert response.headers["location"] == settings.frontend_page(LOGIN_PATH)
        cookies = cookies_set_by(response)
        assert "HttpOnly" in cookies["pending_signup"]
        assert "Max-Age=0" in cookies["access_token"]
        profile = device.get("/api/profiles/me")
        assert [profile.status_code, profile.json()] == [200, ANA_PENDING]
        assert session_of(device) == LOGGED_OUT
    assert world.scalar(select(func.count()).select_from(User)) == 0


def test_choosing_manager_starts_the_session(world: World, ana_phone: TestClient) -> None:
    response = ana_phone.post("/api/profiles/manager", json={"phone": PHONE})
    manager = {**ANA_PENDING, "phone": PHONE, "role": "manager"}
    assert [response.status_code, response.json()] == [201, manager]
    cookies = cookies_set_by(response)
    assert "HttpOnly" in cookies["access_token"]
    assert "Max-Age=0" in cookies["pending_signup"]
    assert session_of(ana_phone) == [200, {"id": 1, **ANA, "role": "manager"}]
    assert world.scalar(select(func.count()).select_from(User)) == 1
    assert world.scalar(select(User.session_version).where(User.role == "manager")) == 1


@pytest.mark.parametrize(
    ("device", "roles", "detail"),
    [
        ("ana_phone", ["donor", "manager"], "Você já escolheu o seu papel."),
        ("ana_laptop", ["donor"], "Já existe um usuário cadastrado com o e-mail ana@exemplo.com."),
    ],
)
def test_role_cannot_be_chosen_twice(
    world: World, request: pytest.FixtureRequest, device: str, roles: list[str], detail: str
) -> None:
    client: TestClient = request.getfixturevalue(device)
    for role in roles:
        with world.apis.counting() as asked:
            response = client.post(f"/api/profiles/{role}", json=signup("01310-200"))
        assert [response.status_code, response.json()] == [409, {"detail": detail}]
        assert asked == Counter()
    assert world.scalar(select(func.count()).select_from(User)) == 1


def test_logout_ends_every_session_until_the_next_login(
    world: World, ana_phone: TestClient, ana_laptop: TestClient
) -> None:
    world.google.answer_next(email_of("Ana"), "Ana")
    login = ana_laptop.get(CALLBACK)
    assert [login.status_code, login.headers["location"]] == [307, settings.frontend_page()]
    assert "HttpOnly" in cookies_set_by(login)["access_token"]
    assert session_of(ana_laptop)[0] == 200
    response = ana_phone.post("/api/auth/logout")
    assert response.status_code == 204
    cookies = cookies_set_by(response)
    assert "Max-Age=0" in cookies["access_token"]
    assert "Max-Age=0" in cookies["pending_signup"]
    assert [session_of(ana_phone), session_of(ana_laptop)] == [LOGGED_OUT, LOGGED_OUT]
    assert world.scalar(select(User.session_version)) == 2
    world.login("Ana", client=ana_phone)
    assert session_of(ana_phone)[0] == 200


def test_a_tampered_session_cookie_opens_nothing(stranger: TestClient) -> None:
    stranger.cookies.set("access_token", "tampered")
    assert session_of(stranger) == LOGGED_OUT
