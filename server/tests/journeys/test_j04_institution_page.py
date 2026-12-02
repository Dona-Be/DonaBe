from collections import Counter
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from src.models.institution import Institution
from tests.support.external import both_apis, outcome
from tests.support.world import World, reason

ME, FIRST = "/api/institutions/me", "/api/institutions/1"
SE = "POINT(-46.6340827 -23.5500806)"
EDIT = {"trade_name": "AACD", "description": "Reabilitação de crianças com deficiência."}
EDIT |= {"phone": "(11) 2000-0000", "causes": ["health", "people_with_disabilities"]}
EDIT |= {"contact_email": "contato@exemplo.org", "website": "https://exemplo.org"}
EDIT |= {"instagram": "https://instagram.com/exemplo", "facebook": "https://facebook.com/exemplo"}
EDIT |= {"twitter": "https://x.com/exemplo"}
EDIT |= {"complement": "Sala 2", "street": "Praça da Sé", "number": "100"}
EDIT |= {"postal_code": "01001-000"}
SAVED = {**EDIT, "phone": "1120000000", "postal_code": "01001000"}
EMPTIED = {"trade_name": "", "website": "", "twitter": ""}
REMOVED = {"number": "725", "trade_name": None, "website": None, "twitter": None}
NO_LOCATION = "O CEP 69900000 não tem uma localização conhecida. Informe um CEP próximo."
REFUSED = [
    ({"cnpj": "11222333000181"}, ["extra_forbidden", ["body", "cnpj"]]),
    ({"postal_code": "0131020"}, "O CEP informado é inválido."),
]
IDS = [
    ("0", 422, ["greater_than_equal", ["path", "institution_id"]]),
    ("2147483647", 404, "Instituição não encontrada."),
    ("2147483648", 422, ["less_than_equal", ["path", "institution_id"]]),
]


@pytest.fixture(scope="module")
def ana(world: World) -> TestClient:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def bruno(world: World) -> TestClient:
    return world.manager("Bruno")


@pytest.fixture(scope="module")
def maria(world: World) -> TestClient:
    return world.donor("Maria")


@pytest.fixture(scope="module")
def visitor(world: World) -> TestClient:
    return world.visitor()


@pytest.fixture(scope="module", autouse=True)
def cast(
    world: World, story: SimpleNamespace, ana: TestClient, bruno: TestClient, maria: TestClient
) -> None:
    story.first = world.institution(ana, "60979457000111")
    world.institution(bruno, "11222333000181")
    world.institution(ana, "12345678000195")
    story.open = [world.need(ana, 1, "Fraldas", quantity="50 pacotes")]
    chair = world.need(ana, 1, "Cadeira de rodas")
    toys = world.need(ana, 1, "Brinquedos")
    story.open.append(world.need(ana, 1, "Leite em pó"))
    for need, action in [(chair, "fulfill"), (toys, "close")]:
        assert ana.post(f"/api/needs/{need['id']}/{action}").status_code == 200


def test_manager_lists_only_own_institutions_oldest_first(
    ana: TestClient, bruno: TestClient
) -> None:
    listed = [[item["id"] for item in client.get(ME).json()] for client in (ana, bruno)]
    assert listed == [[1, 3], [2]]


def test_owner_edits_and_a_new_cep_moves_the_institution(
    world: World, ana: TestClient, story: SimpleNamespace
) -> None:
    with world.apis.counting() as asked:
        response = ana.patch(FIRST, json=EDIT)
    story.edited = response.json()
    moved = Counter([("awesomeapi", "01001000")])
    assert outcome(response, asked) == [200, {**story.first, **SAVED}, moved]
    assert world.point(Institution, Institution.id == 1) == SE


def test_null_keeps_same_cep_skips_lookup_and_empty_text_removes(
    world: World, ana: TestClient, story: SimpleNamespace
) -> None:
    body = {"postal_code": "01001-000", "number": "725", "description": None, "causes": None}
    with world.apis.counting() as asked:
        response = ana.patch(FIRST, json={**body, **EMPTIED})
    assert outcome(response, asked) == [200, {**story.edited, **REMOVED}, Counter()]


def test_cep_without_coordinates_keeps_the_old_point(world: World, ana: TestClient) -> None:
    with world.apis.counting() as asked:
        response = ana.patch(FIRST, json={"number": "726", "postal_code": "69900-000"})
    assert outcome(response, asked) == [422, {"detail": NO_LOCATION}, both_apis("69900000")]
    kept = ana.get(ME).json()[0]
    point = world.point(Institution, Institution.id == 1)
    assert [kept["number"], kept["postal_code"], point] == ["725", "01001000", SE]


@pytest.mark.parametrize(("body", "expected"), REFUSED)
def test_invalid_changes_are_refused(
    world: World, ana: TestClient, body: dict[str, str], expected: object
) -> None:
    before = ana.get(ME).json()
    with world.apis.counting() as asked:
        response = ana.patch(FIRST, json=body)
    assert [response.status_code, reason(response), asked] == [422, expected, Counter()]
    assert ana.get(ME).json() == before


def test_another_manager_cannot_edit(world: World, bruno: TestClient) -> None:
    response = bruno.patch(FIRST, json={"number": "1"})
    assert response.status_code == 403
    assert response.json() == {"detail": "Apenas o gestor da instituição pode editá-la."}
    assert world.scalar(select(Institution.number).where(Institution.id == 1)) == "725"


def test_public_page_shows_only_open_needs(
    visitor: TestClient, maria: TestClient, story: SimpleNamespace
) -> None:
    shown = ("id", "title", "description", "quantity")
    needs = [{key: need[key] for key in shown} for need in story.open]
    page = {**story.edited, **REMOVED, "open_needs": needs}
    answers = [reader.get(FIRST) for reader in (visitor, maria)]
    assert [[answer.status_code, answer.json()] for answer in answers] == [[200, page]] * 2


@pytest.mark.parametrize(("institution_id", "status", "expected"), IDS)
def test_public_page_needs_an_existing_id(
    visitor: TestClient, institution_id: str, status: int, expected: object
) -> None:
    response = visitor.get(f"/api/institutions/{institution_id}")
    assert [response.status_code, reason(response)] == [status, expected]


def test_a_manager_who_signed_up_first_cannot_edit_either(world: World, ana: TestClient) -> None:
    response = ana.patch("/api/institutions/2", json={"number": "1"})
    assert response.status_code == 403
    assert response.json() == {"detail": "Apenas o gestor da instituição pode editá-la."}
    assert world.scalar(select(Institution.number).where(Institution.id == 2)) == "724"
