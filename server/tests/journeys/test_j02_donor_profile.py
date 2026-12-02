from collections import Counter

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from src.domain.enums import Cause
from src.models.user import Donor, User
from tests.support.external import DOWN, both_apis
from tests.support.world import World, cookies_set_by, email_of, reason, signup

DONOR, ME = "/api/profiles/donor", "/api/profiles/me"
CAUSES = [cause.value for cause in Cause]
HOME, ACRE = "POINT(-46.6542596 -23.5632188)", "POINT(-67.0586977 -10.0763918)"
NO_LOCATION = "O CEP 69900000 não tem uma localização conhecida. Informe um CEP próximo."
BAD_PHONE = "O telefone informado é inválido."
SIGNED_UP = {"email": "maria@exemplo.com", "name": "Maria", "picture_url": None, "role": "donor"}
RENAMED = {"name": "Maria Souza", "phone": "1120000000", "preferred_causes": CAUSES}
TWO, HEALTH_FIRST = ["animals", "health"], ["health", "animals"]
Asked = Counter[tuple[str, str]]
REFUSALS = [
    ("99999-999", 404, "Nenhum endereço encontrado para o CEP 99999999.", both_apis("99999999")),
    ("70150-900", 503, DOWN, both_apis("70150900")),
    ("0131020", 422, "O CEP informado é inválido.", Counter()),
    ("40000-000", 422, "O CEP informado é inválido.", Counter([("awesomeapi", "40000000")])),
]
INVALID_SIGNUPS = [
    (signup("70040-010", phone="(25) 99999-0000"), BAD_PHONE),
    (signup("01310-200", phone="(11) 9999-000"), BAD_PHONE),
    (signup("01310-200", [*CAUSES, "animals"]), ["too_long", ["body", "preferred_causes"]]),
]
EDITS = [
    ({**RENAMED, "phone": "(11) 2000-0000", "postal_code": "01310200"}, RENAMED),
    ({"preferred_causes": [*HEALTH_FIRST, "health"]}, {"preferred_causes": HEALTH_FIRST}),
    ({"phone": None}, {}),
    ({"phone": ""}, {"phone": None}),
]
PAULA = {"name": "Maria Paula", "postal_code": "69900-000"}
MOVES = [
    (PAULA, 422, "01310200", both_apis("69900000"), HOME),
    ({"postal_code": "69945-000"}, 200, "69945000", Counter([("awesomeapi", "69945000")]), ACRE),
]
BAD_NAMES = [("   ", "string_pattern_mismatch"), ("M" * 101, "string_too_long")]


def location(world: World, name: str) -> str | None:
    return world.scalar(select(func.ST_AsText(Donor.location)).where(Donor.email == email_of(name)))


@pytest.fixture(scope="module")
def maria(world: World) -> TestClient:
    return world.pending("Maria")


@pytest.mark.parametrize("row", REFUSALS)
def test_unknown_or_unreachable_cep_creates_nobody(
    world: World, maria: TestClient, row: tuple[str, int, str, Asked]
) -> None:
    cep, status, detail, expected = row
    with world.apis.counting() as asked:
        response = maria.post(DONOR, json=signup(cep))
    assert [response.status_code, response.json(), asked] == [status, {"detail": detail}, expected]
    assert response.headers.get("retry-after") == ("60" if status == 503 else None)
    assert world.scalar(select(func.count()).select_from(User)) == 0


@pytest.mark.parametrize(("body", "expected"), INVALID_SIGNUPS)
def test_invalid_phone_or_too_many_causes_creates_nobody(
    world: World, maria: TestClient, body: dict[str, object], expected: object
) -> None:
    with world.apis.counting() as asked:
        response = maria.post(DONOR, json=body)
    assert [response.status_code, reason(response), asked] == [422, expected, Counter()]
    assert world.scalar(select(func.count()).select_from(User)) == 0


def test_donor_signup_saves_the_place_of_the_cep(world: World, maria: TestClient) -> None:
    with world.apis.counting() as asked:
        response = maria.post(DONOR, json=signup("01310-200", [*TWO, "animals"], "(11) 99999-0000"))
    assert response.status_code == 201
    assert response.json() == maria.get(ME).json()
    signed_up = {**SIGNED_UP, "phone": "11999990000", "postal_code": "01310200"}
    assert response.json() == {**signed_up, "preferred_causes": TWO}
    assert "HttpOnly" in cookies_set_by(response)["access_token"]
    assert [asked, location(world, "Maria")] == [Counter([("awesomeapi", "01310200")]), HOME]


def test_donor_edits_without_a_new_lookup(world: World, maria: TestClient) -> None:
    profile = maria.get(ME).json()
    for body, changes in EDITS:
        with world.apis.counting() as asked:
            response = maria.patch(ME, json=body)
        profile = {**profile, **changes}
        assert [response.status_code, response.json(), asked] == [200, profile, Counter()]
        assert maria.get(ME).json() == profile


@pytest.mark.parametrize("row", MOVES)
def test_new_cep_moves_the_donor(
    world: World, maria: TestClient, row: tuple[dict[str, str], int, str, Asked, str]
) -> None:
    body, status, saved, expected, point = row
    before = maria.get(ME).json()
    with world.apis.counting() as asked:
        response = maria.patch(ME, json=body)
    after = maria.get(ME).json()
    assert response.status_code == status
    assert response.json() == (after if status == 200 else {"detail": NO_LOCATION})
    assert after == {**before, "postal_code": saved}
    assert [asked, location(world, "Maria")] == [expected, point]


@pytest.mark.parametrize(("name", "kind"), [*BAD_NAMES, ("Maria\x00", "value_error")])
def test_invalid_names_leave_the_profile_untouched(maria: TestClient, name: str, kind: str) -> None:
    before = maria.get(ME).json()
    response = maria.patch(ME, json={"name": name})
    assert [response.status_code, reason(response)] == [422, [kind, ["body", "name"]]]
    assert maria.get(ME).json() == before


def test_manager_profile_has_no_donor_fields(world: World) -> None:
    bruno = world.manager("Bruno")
    with world.apis.counting() as asked:
        response = bruno.patch(ME, json={"name": "Bruno Souza", "postal_code": "01310-200"})
    assert response.status_code == 422
    assert response.json() == {"detail": "O campo postal_code não faz parte do seu perfil."}
    assert [asked, bruno.get(ME).json()["name"]] == [Counter(), "Bruno"]


def test_signup_falls_back_to_brasilapi_when_awesomeapi_is_down(world: World) -> None:
    joana = world.pending("Joana")
    with world.apis.counting() as asked:
        response = joana.post(DONOR, json=signup("05407-002"))
    assert response.status_code == 201
    assert [response.json()["role"], response.json()["postal_code"]] == ["donor", "05407002"]
    assert [asked, location(world, "Joana")] == [both_apis("05407002"), "POINT(-46.63611 -23.5475)"]


@pytest.mark.parametrize(
    ("cep", "point"),
    [("20040-002", "POINT(-43.2096 -22.9035)"), ("30130-010", "POINT(-43.9345 -19.9167)")],
)
def test_brasilapi_finds_what_awesomeapi_lacks(
    world: World, maria: TestClient, cep: str, point: str
) -> None:
    with world.apis.counting() as asked:
        response = maria.patch(ME, json={"postal_code": cep})
    digits = cep.replace("-", "")
    assert [response.status_code, response.json()["postal_code"]] == [200, digits]
    assert [asked, location(world, "Maria")] == [both_apis(digits), point]
