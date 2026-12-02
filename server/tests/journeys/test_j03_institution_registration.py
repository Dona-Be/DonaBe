from collections import Counter
from types import SimpleNamespace as Story

import pytest
from fastapi.testclient import TestClient as Client
from sqlalchemy import select

from src.models.institution import Institution
from tests.support.companies import AACD_PREVIEW, AACD_REGISTERED
from tests.support.external import DOWN, LIMITED, outcome
from tests.support.world import World, reason, registration

LOOKUP, INSTITUTIONS, ME = "/api/institutions/lookup", "/api/institutions", "/api/institutions/me"
AACD, LAR, NO_CEP, UNSEEN = "60979457000111", "11222333000181", "66777888000181", "77888999000181"
NO_ADDRESS = "O endereço do CNPJ está incompleto. Informe rua, número, bairro e CEP."
LIMITED_NATURE = "2062 - Sociedade Empresária Limitada"
NATURE = f"Não é possível cadastrar instituições com a natureza jurídica {LIMITED_NATURE}."
REFUSED = [
    ("00360305000104", "lookup", 404, "Nenhuma empresa encontrada com o CNPJ 00360305000104."),
    ("22333444000181", "register", 422, "Não é possível cadastrar um CNPJ que não está ativo."),
    ("33444555000181", "register", 422, NATURE),
    ("44555666000181", "lookup", 503, DOWN),
    ("55666777000181", "register", 503, LIMITED),
]
ACTIVE = "OK - Situação cadastral: ATIVA "
RICE = "NÃO - Atividade principal: 0111301 - Cultivo de arroz"
TYPES = [
    ("00.000.000/e08g-12", "00000000E08G12", "foundation", "likely_charity", ACTIVE),
    ("60701190000104", "60701190000104", "religious_organization", "nonprofit", RICE),
]
INVALID = [
    ("description", "x" * 2001, "string_too_long", "String should have at most 2000 characters"),
    ("description", "a\x00b", "value_error", "must not contain the NUL character"),
    ("website", "javascript:alert(1)", "string_pattern_mismatch", "should match pattern"),
]
FORMATS = [
    ("phone", "(11) 9999-000", "O telefone informado é inválido."),
    ("postal_code", "0131020", "O CEP informado é inválido."),
]


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


def test_invalid_cnpj_is_refused_without_external_request(world: World, ana: Client) -> None:
    lookup = world.apis.outcome_of(lambda: ana.get(LOOKUP, params={"cnpj": "60.979.457/0001-10"}))
    assert lookup == [422, {"detail": "O CNPJ informado é inválido."}, Counter()]


def test_lookup_previews_and_registration_saves_the_official_data(
    world: World, ana: Client, story: Story
) -> None:
    preview = world.apis.outcome_of(lambda: ana.get(LOOKUP, params={"cnpj": "60.979.457/0001-11"}))
    assert preview == [200, AACD_PREVIEW, Counter([("cnpja", AACD)])]
    assert ana.get(ME).json() == []
    with world.apis.counting() as asked:
        response = ana.post(INSTITUTIONS, json=registration(AACD))
    story.aacd = response.json()
    saved = Counter([("cnpja", AACD), ("awesomeapi", "04027000")])
    assert outcome(response, asked) == [201, {**AACD_REGISTERED, "id": 1}, saved]
    assert ana.get(ME).json() == [story.aacd]
    assert world.point(Institution, Institution.cnpj == AACD) == "POINT(-46.6510956 -23.5977183)"
    data = world.scalar(select(Institution.cnpj_data).where(Institution.cnpj == AACD))
    assert ["phones" in data, "emails" in data, "members" in data["company"]] == [False] * 3


@pytest.mark.parametrize("row", REFUSED)
def test_cnpj_refused_by_the_registry_or_the_external_service(
    world: World, ana: Client, row: tuple[str, str, int, str]
) -> None:
    cnpj, route, status, detail = row
    before = world.count(Institution)
    with world.apis.counting() as asked:
        if route == "lookup":
            response = ana.get(LOOKUP, params={"cnpj": cnpj})
        else:
            response = ana.post(INSTITUTIONS, json=registration(cnpj))
    assert outcome(response, asked) == [status, {"detail": detail}, Counter([("cnpja", cnpj)])]
    assert response.headers.get("retry-after") == ("60" if status == 503 else None)
    assert world.count(Institution) == before


def test_registered_cnpj_is_refused_before_any_request(world: World, story: Story) -> None:
    bruno = world.manager("Bruno")
    lookup = world.apis.outcome_of(lambda: bruno.get(LOOKUP, params={"cnpj": story.aacd["cnpj"]}))
    taken = {"detail": f"Já existe uma instituição cadastrada com o CNPJ {AACD}."}
    assert lookup == [409, taken, Counter()]


def test_manager_details_override_the_official_data(world: World, ana: Client) -> None:
    typed = {"trade_name": "  Lar Esperança  ", "description": "d" * 2000, "complement": "   "}
    typed |= {"phone": "(11) 99999-0000", "contact_email": "contato@exemplo.org"}
    typed |= {"website": "https://lar.org", "postal_code": "01310-200"}
    typed["causes"] = ["elderly", "health", "elderly"]
    sent = world.apis.outcome_of(lambda: ana.post(INSTITUTIONS, json={"cnpj": LAR, **typed}))
    clean = {"trade_name": "Lar Esperança", "phone": "11999990000", "postal_code": "01310200"}
    activity = "OK - Atividade principal: 8800600 - Serviços de assistência social sem alojamento"
    expected = {**AACD_REGISTERED, **typed, **clean, "id": 2, "cnpj": LAR, "complement": None}
    expected |= {"causes": ["elderly", "health"], "verdict": "likely_charity"}
    expected["reasons"] = [*AACD_PREVIEW["reasons"][:2], activity]
    requests = Counter([("cnpja", LAR), ("awesomeapi", "01310200")])
    assert sent == [201, expected, requests]
    assert world.point(Institution, Institution.cnpj == LAR) == "POINT(-46.6542596 -23.5632188)"


def test_incomplete_official_address_must_be_completed(world: World, ana: Client) -> None:
    only_cnpja = Counter([("cnpja", NO_CEP)])
    with world.apis.counting() as looked:
        preview = ana.get(LOOKUP, params={"cnpj": NO_CEP})
    blank = [preview.json()[key] for key in ("postal_code", "trade_name", "complement")]
    assert [preview.status_code, blank, looked] == [200, [None] * 3, only_cnpja]
    refused = world.apis.outcome_of(lambda: ana.post(INSTITUTIONS, json=registration(NO_CEP)))
    assert refused == [422, {"detail": NO_ADDRESS}, only_cnpja]
    response = ana.post(INSTITUTIONS, json=registration(NO_CEP, postal_code="01310-200"))
    assert [response.status_code, response.json()["postal_code"]] == [201, "01310200"]


@pytest.mark.parametrize("row", TYPES)
def test_legal_nature_decides_the_type(ana: Client, row: tuple[str, ...]) -> None:
    raw, cnpj, kind, verdict, motive = row
    body = ana.get(LOOKUP, params={"cnpj": raw}).json()
    assert [body["cnpj"], body["type"], body["verdict"]] == [cnpj, kind, verdict]
    assert motive in body["reasons"]


@pytest.mark.parametrize("row", INVALID)
def test_invalid_details_register_nothing(world: World, ana: Client, row: tuple[str, ...]) -> None:
    field, value, kind, message = row
    with world.apis.counting() as asked:
        response = ana.post(INSTITUTIONS, json=registration(UNSEEN, **{field: value}))
    expected = [422, [kind, ["body", field]], Counter()]
    assert [response.status_code, reason(response), asked] == expected
    assert message in response.json()["detail"][0]["msg"]
    assert world.scalar(select(Institution.id).where(Institution.cnpj == UNSEEN)) is None


def test_invalid_phone_or_cep_is_refused_before_the_cnpj_lookup(world: World, ana: Client) -> None:
    for field, value, detail in FORMATS:
        with world.apis.counting() as asked:
            response = ana.post(INSTITUTIONS, json=registration(UNSEEN, **{field: value}))
        assert outcome(response, asked) == [422, {"detail": detail}, Counter()]
    assert world.scalar(select(Institution.id).where(Institution.cnpj == UNSEEN)) is None


def test_check_digits_above_the_right_ones_are_refused(world: World) -> None:
    bruno = world.login("Bruno")
    lookup = world.apis.outcome_of(lambda: bruno.get(LOOKUP, params={"cnpj": "60979457000112"}))
    assert lookup == [422, {"detail": "O CNPJ informado é inválido."}, Counter()]
