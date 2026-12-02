import httpx2
import pytest
from fastapi.testclient import TestClient as Client
from sqlalchemy import select

from src.models.user import User
from tests.support.contacts import PHONE
from tests.support.world import World, cookies_set_by, reason, signup

REGISTER, LOGIN, ME, SESSION = (
    "/api/auth/register",
    "/api/auth/login",
    "/api/profiles/me",
    "/api/auth/me",
)
PASSWORD = "senha-de-teste"
WRONG = [401, {"detail": "E-mail ou senha incorretos."}]
TAKEN = "Já existe um usuário cadastrado com o e-mail {}."
LUCAS = {"name": "Lucas", "email": "Lucas@Example.com", "password": PASSWORD}
NOT_YET = dict.fromkeys(["phone", "role", "postal_code", "preferred_causes"])
PENDING = {"email": "lucas@example.com", "name": "Lucas", "picture_url": None, **NOT_YET}
DONOR = {**PENDING, "phone": PHONE, "role": "donor", "postal_code": "01310200"}
DONOR |= {"preferred_causes": ["animals", "health"]}
INVALID = [
    ({**LUCAS, "password": "a" * 7}, ["string_too_short", ["body", "password"]]),
    ({**LUCAS, "password": "a" * 129}, ["string_too_long", ["body", "password"]]),
    ({**LUCAS, "name": "   "}, ["string_pattern_mismatch", ["body", "name"]]),
    ({**LUCAS, "name": "L" * 101}, ["string_too_long", ["body", "name"]]),
    ({**LUCAS, "email": "lucas"}, ["string_pattern_mismatch", ["body", "email"]]),
]


def answer(response: httpx2.Response) -> list[object]:
    return [response.status_code, response.json()]


def hash_of(world: World, email: str) -> str | None:
    return world.scalar(select(User.hashed_password).where(User.email == email))


@pytest.fixture(scope="module")
def lucas(world: World) -> Client:
    return world.visitor()


def test_register_starts_a_pending_signup(world: World, lucas: Client) -> None:
    response = lucas.post(REGISTER, json=LUCAS)
    assert answer(response) == [201, PENDING]
    cookies = cookies_set_by(response)
    assert "HttpOnly" in cookies["pending_signup"]
    assert "Max-Age=0" in cookies["access_token"]
    assert answer(lucas.get(ME)) == [200, PENDING]
    assert world.count(User) == 0


def test_a_pending_signup_cannot_log_in(world: World) -> None:
    response = world.visitor().post(LOGIN, json={"email": LUCAS["email"], "password": PASSWORD})
    assert answer(response) == WRONG


@pytest.mark.parametrize(("body", "expected"), INVALID)
def test_invalid_registrations_start_nothing(
    world: World, body: dict[str, str], expected: list[object]
) -> None:
    response = world.visitor().post(REGISTER, json=body)
    assert [response.status_code, reason(response)] == [422, expected]
    assert cookies_set_by(response) == {}


def test_choosing_donor_keeps_the_password(world: World, lucas: Client) -> None:
    response = lucas.post("/api/profiles/donor", json=signup("01310-200"))
    assert answer(response) == [201, DONOR]
    saved = hash_of(world, "lucas@example.com")
    assert saved is not None
    assert saved.startswith("$argon2id$")
    assert PASSWORD not in saved


def test_the_password_logs_in_on_another_device(world: World) -> None:
    laptop = world.visitor()
    response = laptop.post(LOGIN, json={"email": "LUCAS@example.com", "password": PASSWORD})
    assert answer(response) == [200, DONOR]
    cookies = cookies_set_by(response)
    assert "HttpOnly" in cookies["access_token"]
    assert "Max-Age=0" in cookies["pending_signup"]
    assert laptop.get(SESSION).json()["email"] == "lucas@example.com"


def test_wrong_password_unknown_email_or_google_account_are_refused(world: World) -> None:
    world.donor("Maria")
    tries = [
        {"email": "lucas@example.com", "password": "senha-errada"},
        {"email": "ninguem@example.com", "password": PASSWORD},
        {"email": "maria@exemplo.com", "password": PASSWORD},
    ]
    visitor = world.visitor()
    for body in tries:
        response = visitor.post(LOGIN, json=body)
        assert answer(response) == WRONG
        assert cookies_set_by(response) == {}


def test_a_taken_email_cannot_register(world: World) -> None:
    before = world.count(User)
    for email in ("lucas@example.com", "MARIA@exemplo.com"):
        response = world.visitor().post(REGISTER, json={**LUCAS, "email": email})
        assert answer(response) == [409, {"detail": TAKEN.format(email.lower())}]
        assert cookies_set_by(response) == {}
    assert world.count(User) == before


def test_choosing_manager_keeps_the_password_too(world: World) -> None:
    bia = world.visitor()
    body = {"name": "Bia", "email": "bia@example.com", "password": PASSWORD}
    assert bia.post(REGISTER, json=body).status_code == 201
    created = bia.post("/api/profiles/manager", json={"phone": PHONE})
    assert [created.status_code, created.json()["role"]] == [201, "manager"]
    assert bia.post("/api/auth/logout").status_code == 204
    response = bia.post(LOGIN, json={"email": "bia@example.com", "password": PASSWORD})
    assert [response.status_code, response.json()["role"]] == [200, "manager"]
    assert bia.get(SESSION).status_code == 200


def test_a_huge_password_is_refused_before_hashing(world: World) -> None:
    body = {"email": "bia@example.com", "password": "a" * 129}
    response = world.visitor().post(LOGIN, json=body)
    assert [response.status_code, reason(response)] == [
        422,
        ["string_too_long", ["body", "password"]],
    ]
