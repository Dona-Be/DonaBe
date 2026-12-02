from collections import Counter

import pytest
from fastapi.testclient import TestClient as Client

from src.models.institution import Institution
from src.models.user import User
from tests.support.contacts import CONTACT, PHONE, registration
from tests.support.world import World, reason, signup

ME, INSTITUTIONS, FIRST = "/api/profiles/me", "/api/institutions", "/api/institutions/1"
AACD = "60979457000111"
BAD_PHONE = "O telefone informado é inválido."
NOT_AN_EMAIL = ["string_pattern_mismatch", ["body", "contact_email"]]
NOT_A_LINK = ["string_pattern_mismatch", ["body", "twitter"]]
TWITTER = "https://x.com/exemplo"
SIGNUPS = [
    ("donor", {"postal_code": "01310-200", "preferred_causes": []}, ["missing", ["body", "phone"]]),
    ("donor", signup("01310-200", phone=""), BAD_PHONE),
    ("manager", None, ["missing", ["body"]]),
    ("manager", {}, ["missing", ["body", "phone"]]),
    ("manager", {"phone": ""}, BAD_PHONE),
    ("manager", {"phone": "(11) 9999-000"}, BAD_PHONE),
]
REGISTRATIONS = [
    ({"cnpj": AACD, "contact_email": CONTACT["contact_email"]}, ["missing", ["body", "phone"]]),
    (registration(AACD, phone=None), ["string_type", ["body", "phone"]]),
    (registration(AACD, phone="  "), BAD_PHONE),
    ({"cnpj": AACD, "phone": PHONE}, ["missing", ["body", "contact_email"]]),
    (registration(AACD, contact_email=""), NOT_AN_EMAIL),
    (registration(AACD, contact_email="contato"), NOT_AN_EMAIL),
    (registration(AACD, twitter="javascript:alert(1)"), NOT_A_LINK),
]
EDITS = [({"phone": ""}, BAD_PHONE), ({"contact_email": " "}, NOT_AN_EMAIL)]


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.mark.parametrize(("role", "body", "expected"), SIGNUPS)
def test_a_signup_without_a_valid_phone_creates_nobody(
    world: World, role: str, body: dict[str, object] | None, expected: object
) -> None:
    pending = world.pending("Joana")
    with world.apis.counting() as asked:
        response = pending.post(f"/api/profiles/{role}", json=body)
    assert [response.status_code, reason(response), asked] == [422, expected, Counter()]
    assert world.count(User) == 0


def test_the_phone_of_a_profile_cannot_be_removed(world: World) -> None:
    maria = world.donor("Maria")
    for phone in ("", "   "):
        refused = maria.patch(ME, json={"phone": phone})
        assert [refused.status_code, reason(refused)] == [422, BAD_PHONE]
    kept = maria.patch(ME, json={"phone": None, "name": "Maria Souza"})
    profile = kept.json()
    assert [kept.status_code, profile["phone"], profile["name"]] == [200, PHONE, "Maria Souza"]


@pytest.mark.parametrize(("body", "expected"), REGISTRATIONS)
def test_a_registration_without_valid_contacts_saves_nothing(
    world: World, ana: Client, body: dict[str, object], expected: object
) -> None:
    with world.apis.counting() as asked:
        response = ana.post(INSTITUTIONS, json=body)
    assert [response.status_code, reason(response), asked] == [422, expected, Counter()]
    assert world.count(Institution) == 0


def test_the_registration_saves_the_contacts_and_the_twitter(ana: Client) -> None:
    response = ana.post(INSTITUTIONS, json=registration(AACD, twitter=TWITTER))
    saved = [response.json()[key] for key in ("phone", "contact_email", "twitter")]
    assert [response.status_code, saved] == [201, [PHONE, CONTACT["contact_email"], TWITTER]]
    assert ana.get(FIRST).json()["twitter"] == TWITTER


@pytest.mark.parametrize(("body", "expected"), EDITS)
def test_an_edit_cannot_remove_a_contact(
    ana: Client, body: dict[str, str], expected: object
) -> None:
    before = ana.get(FIRST).json()
    response = ana.patch(FIRST, json=body)
    assert [response.status_code, reason(response)] == [422, expected]
    assert ana.get(FIRST).json() == before


def test_null_keeps_the_contacts_and_an_empty_twitter_removes_it(ana: Client) -> None:
    body = {"phone": None, "contact_email": None, "twitter": ""}
    response = ana.patch(FIRST, json=body)
    kept = [response.json()[key] for key in ("phone", "contact_email", "twitter")]
    assert [response.status_code, kept] == [200, [PHONE, CONTACT["contact_email"], None]]
