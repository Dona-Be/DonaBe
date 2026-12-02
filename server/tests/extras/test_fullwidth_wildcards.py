# a fullwidth wildcard in the name search became a real wildcard
from fastapi.testclient import TestClient
from sqlalchemy import select

from src.domain.enums import Verdict
from src.models.user import Manager
from tests.support.rows import InstitutionRow, institution_of, maria_at
from tests.support.world import World

LAR = InstitutionRow("Lar 100% Animal", "40000001000100", 7, Verdict.LIKELY_CHARITY)
ABRIGO = InstitutionRow("Abrigo Amigo", "40000002000100", 3, Verdict.NONPROFIT)
FULLWIDTH_PERCENT, FULLWIDTH_LOW_LINE = chr(0xFF05), chr(0xFF3F)


def names(maria: TestClient, q: str) -> list[str]:
    params = {"strategy": "cause_text", "q": q}
    page = maria.get("/api/institutions/search", params=params).json()
    return [item["legal_name"] for item in page["results"]]


def test_name_search_takes_fullwidth_wildcards_literally(world: World) -> None:
    world.manager("Ana")
    with world.session() as db:
        maria_at(db, 0)
        ana = db.scalars(select(Manager)).one()
        for row in (LAR, ABRIGO):
            institution_of(db, ana, row)
    maria = world.login("Maria")

    found = [names(maria, FULLWIDTH_PERCENT), names(maria, FULLWIDTH_LOW_LINE)]

    assert found == [["Lar 100% Animal"], []]
