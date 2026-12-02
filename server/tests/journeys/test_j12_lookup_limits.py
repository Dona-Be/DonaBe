from collections import Counter
from types import SimpleNamespace as Story

import pytest
from fastapi.testclient import TestClient as Client

from tests.support.contacts import registration
from tests.support.world import World, signup

DONOR, ME, INSTITUTIONS = "/api/profiles/donor", "/api/profiles/me", "/api/institutions"
BAD_CEP, BAD_CNPJ = "O CEP informado é inválido.", "O CNPJ informado é inválido."
TOO_MANY = "Muitas tentativas. Tente novamente mais tarde."
LOGIN = "Você precisa entrar para continuar."
MARIA_CEP = ("awesomeapi", "01310200")


@pytest.fixture(scope="module")
def joana(world: World) -> Client:
    return world.pending("Joana")


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


def test_cep_lookups_stop_at_twenty_per_account(world: World, joana: Client, story: Story) -> None:
    with world.apis.counting() as asked:
        refused = [joana.post(DONOR, json=signup("0131020")) for _ in range(20)]
        limited = joana.post(DONOR, json=signup("01310-200"))
    edit = joana.patch(ME, json={"name": "Joana Souza"})
    # another account has its own count
    story.maria = world.pending("Maria")
    with world.apis.counting() as signup_asked:
        registered = story.maria.post(DONOR, json=signup("01310-200"))
    story.signup_asked = signup_asked
    answers = [[response.status_code, response.json()] for response in [*refused, limited, edit]]
    assert answers == [[422, {"detail": BAD_CEP}]] * 20 + [
        [429, {"detail": TOO_MANY}],
        [401, {"detail": LOGIN}],
    ]
    assert [asked, registered.status_code] == [Counter(), 201]


def test_profile_edits_count_even_without_a_lookup(world: World, story: Story) -> None:
    with world.apis.counting() as asked:
        edits = [story.maria.patch(ME, json={"name": "Maria Souza"}) for _ in range(20)]
    assert [edit.status_code for edit in edits] == [200] * 19 + [429]
    assert edits[-1].json() == {"detail": TOO_MANY}
    # the signup was the only lookup of the account, and BrasilAPI got none
    assert story.signup_asked + asked == Counter([MARIA_CEP])


def test_registrations_count_on_both_limits(world: World, ana: Client) -> None:
    with world.apis.counting() as asked:
        refused = [ana.post(INSTITUTIONS, json=registration("1")) for _ in range(20)]
        lookup = ana.get(f"{INSTITUTIONS}/lookup", params={"cnpj": "1"})
        edit = ana.patch(f"{INSTITUTIONS}/1", json={})
    answers = [[response.status_code, response.json()] for response in [*refused, lookup, edit]]
    assert answers == [[422, {"detail": BAD_CNPJ}]] * 20 + [[429, {"detail": TOO_MANY}]] * 2
    assert asked == Counter()
