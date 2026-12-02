import pytest
from fastapi.testclient import TestClient as Client

from src.api.rate_limits import LOGIN_FAILURES_PER_EMAIL
from src.services.users import UserService
from tests.support.contacts import PHONE
from tests.support.world import World

REGISTER, LOGIN = "/api/auth/register", "/api/auth/login"
PASSWORD = "senha-de-teste"
LUCAS = "lucas@example.com"
TOO_MANY = {"detail": "Muitas tentativas. Tente novamente mais tarde."}
Headers = dict[str, str]


def via(address: str) -> Headers:
    # the first forwarded address is the visitor, the rest are proxies
    return {"X-Forwarded-For": f"{address}, 10.0.0.1"}


@pytest.fixture(scope="module")
def visitor(world: World) -> Client:
    lucas = world.visitor()
    body = {"name": "Lucas", "email": LUCAS, "password": PASSWORD}
    assert lucas.post(REGISTER, json=body).status_code == 201
    assert lucas.post("/api/profiles/manager", json={"phone": PHONE}).status_code == 201
    return world.visitor()


def logins(
    visitor: Client, headers: Headers, passwords: list[str], email: str = LUCAS
) -> list[int]:
    answers = []
    for password in passwords:
        body = {"email": email, "password": password}
        response = visitor.post(LOGIN, json=body, headers=headers)
        if response.status_code == 429:
            assert response.json() == TOO_MANY
        answers.append(response.status_code)
    return answers


def test_five_wrong_passwords_block_the_email_only_from_that_address(visitor: Client) -> None:
    blocked = logins(visitor, via("198.51.100.1"), ["errada"] * 5 + [PASSWORD])
    assert blocked == [401] * 5 + [429]
    elsewhere = {"CF-Connecting-IP": "198.51.100.2"}
    assert logins(visitor, elsewhere, [PASSWORD]) == [200]


def test_a_success_takes_back_only_its_own_attempt(visitor: Client) -> None:
    tries = ["errada"] * 4 + [PASSWORD, "errada", PASSWORD]
    assert logins(visitor, via("198.51.100.3"), tries) == [401] * 4 + [200, 401, 429]


def test_thirty_failures_block_an_address_for_every_account(visitor: Client) -> None:
    address = via("198.51.100.4")
    for number in range(6):
        failed = logins(visitor, address, ["errada"] * 5, f"pessoa{number}@example.com")
        assert failed == [401] * 5
    assert logins(visitor, address, [PASSWORD]) == [429]
    assert logins(visitor, via("198.51.100.5"), [PASSWORD]) == [200]


def test_fifty_failures_block_an_email_from_any_address(visitor: Client) -> None:
    for number in range(1, 11):
        failed = logins(visitor, via(f"203.0.113.{number}"), ["errada"] * 5, "bia@example.com")
        assert failed == [401] * 5
    assert logins(visitor, via("203.0.113.11"), ["errada"], "bia@example.com") == [429]


def test_forged_addresses_fall_back_to_the_connection(visitor: Client) -> None:
    forged = [{"X-Forwarded-For": "not-an-address"}, {"X-Forwarded-For": "1" * 46}, {}]
    answers = [logins(visitor, headers, ["errada"] * 2)[-1] for headers in forged]
    assert answers == [401, 401, 429]


def test_a_server_error_is_not_a_wrong_password(
    visitor: Client, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fail(*_: object) -> None:
        raise RuntimeError("database down")

    monkeypatch.setattr(UserService, "authenticate", fail)
    for _ in range(6):
        with pytest.raises(RuntimeError):
            logins(visitor, via("198.51.100.6"), [PASSWORD])
    monkeypatch.undo()
    assert logins(visitor, via("198.51.100.6"), [PASSWORD]) == [200]


def test_a_refusal_per_email_takes_back_the_attempt_per_address(visitor: Client) -> None:
    while LOGIN_FAILURES_PER_EMAIL.count_attempt(LUCAS):
        pass
    assert logins(visitor, via("198.51.100.7"), ["errada"] * 6) == [429] * 6
    LOGIN_FAILURES_PER_EMAIL.reset()
    assert logins(visitor, via("198.51.100.7"), [PASSWORD]) == [200]


def test_fifty_valid_signups_block_an_address(visitor: Client) -> None:
    address, taken = via("192.0.2.1"), {"name": "Lucas", "email": LUCAS, "password": PASSWORD}
    malformed = [visitor.post(REGISTER, json={}, headers=address) for _ in range(60)]
    assert {response.status_code for response in malformed} == {422}
    answers = [visitor.post(REGISTER, json=taken, headers=address) for _ in range(51)]
    assert [answer.status_code for answer in answers] == [409] * 50 + [429]
    assert answers[-1].json() == TOO_MANY
    assert visitor.post(REGISTER, json=taken, headers=via("192.0.2.2")).status_code == 409
