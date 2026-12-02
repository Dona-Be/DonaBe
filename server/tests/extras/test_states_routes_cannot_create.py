# states no route creates, hidden institutions, donors without location
import httpx2
from fastapi.testclient import TestClient
from sqlalchemy import select

from src.domain.enums import Verdict
from src.models.user import Manager
from tests.support.rows import InstitutionRow, institution_of, maria_at, open_need
from tests.support.world import World

SEARCH = "/api/institutions/search"
HIDDEN = [404, {"detail": "Instituição não encontrada."}]
ABRIGO = InstitutionRow("Abrigo Amigo", "40000001000100", 3, Verdict.NONPROFIT)
INACTIVE = InstitutionRow("Saúde Inativa", "40000002000100", 1, Verdict.INACTIVE)
UNLIKELY = InstitutionRow("Saúde Improvável", "40000003000100", 2, Verdict.UNLIKELY)
NOWHERE = InstitutionRow("Sem Localização", "40000004000100", None, Verdict.NONPROFIT)


def town(world: World) -> tuple[int, int]:
    # Maria at home and the institutions of Ana around her
    with world.session() as db:
        maria_at(db, 0)
        ana = db.scalars(select(Manager)).one()
        for row in (ABRIGO, INACTIVE, NOWHERE):
            institution_of(db, ana, row)
        unlikely = institution_of(db, ana, UNLIKELY)
        return unlikely.id, open_need(db, unlikely).id


def names(maria: TestClient, strategy: str) -> list[str]:
    page = maria.get(SEARCH, params={"strategy": strategy}).json()
    return [item["legal_name"] for item in page["results"]]


def refusal(response: httpx2.Response) -> list[object]:
    return [response.status_code, response.json()]


def test_search_hides_hidden_verdicts_and_institutions_without_location(world: World) -> None:
    world.manager("Ana")
    town(world)
    maria = world.login("Maria")

    found = [names(maria, strategy) for strategy in ("nearest", "best_match", "cause_text")]

    assert found == [["Abrigo Amigo"]] * 3


def test_only_the_manager_sees_an_institution_with_a_hidden_verdict(world: World) -> None:
    ana = world.manager("Ana")
    institution_id, need_id = town(world)
    maria = world.login("Maria")
    reads = [
        ("GET", f"/api/institutions/{institution_id}"),
        ("GET", f"/api/institutions/{institution_id}/needs"),
    ]
    acts = [
        ("POST", f"/api/needs/{need_id}/intents"),
        ("GET", f"/api/institutions/{institution_id}/contact?need_id={need_id}"),
    ]

    assert [ana.request(*call).status_code for call in reads] == [200, 200]
    assert [refusal(maria.request(*call)) for call in reads + acts] == [HIDDEN] * 4
    assert [refusal(world.visitor().request(*call)) for call in reads] == [HIDDEN] * 2


def test_a_donor_without_location_cannot_search(world: World) -> None:
    with world.session() as db:
        maria_at(db, None)
    maria = world.login("Maria")

    response = maria.get(SEARCH)

    assert refusal(response) == [
        422,
        {"detail": "Informe seu CEP no perfil para buscar instituições perto de você."},
    ]
