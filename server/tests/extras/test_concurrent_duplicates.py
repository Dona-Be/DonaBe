# a race slipped past the check and hit the unique index
from collections import Counter
from collections.abc import Callable
from typing import Annotated, NamedTuple

import httpx2
import pytest
from fastapi import Depends
from sqlalchemy.orm import Session

from src.api.dependencies import (
    get_db_session,
    get_institution_repository,
    get_intent_repository,
    get_user_repository,
)
from src.main import app
from src.models import Base
from src.models.donation_intent import DonationIntent
from src.models.institution import Institution
from src.models.notification import Notification
from src.models.user import User
from src.repositories.institutions import SqlAlchemyInstitutionRepository
from src.repositories.intents import SqlAlchemyIntentRepository
from src.repositories.users import SqlAlchemyUserRepository
from tests.support.contacts import CONTACT, PHONE
from tests.support.world import World

Send = Callable[[], httpx2.Response]
Repository = SqlAlchemyUserRepository | SqlAlchemyInstitutionRepository | SqlAlchemyIntentRepository


class Race(NamedTuple):
    # the first request, the check it slips past and what the second one gives
    ready: Callable[[World], Send]
    dependency: Callable[..., object]
    late: type[Repository]
    detail: str
    asked: Counter[tuple[str, str]]
    rows: dict[type[Base], int]


class LateUsers(SqlAlchemyUserRepository):
    def find_by_email(self, email: str) -> None:
        return None


class LateInstitutions(SqlAlchemyInstitutionRepository):
    def find_by_cnpj(self, cnpj: str) -> None:
        return None


class LateIntents(SqlAlchemyIntentRepository):
    def find_active(self, need_id: int, donor_id: int) -> None:
        return None


def manager_signup(world: World) -> Send:
    ana = world.pending("Ana")
    pending = ana.cookies["pending_signup"]

    def send() -> httpx2.Response:
        ana.cookies.clear()
        ana.cookies.set("pending_signup", pending)
        return ana.post("/api/profiles/manager", json={"phone": PHONE})

    return send


def registration(world: World) -> Send:
    ana = world.manager("Ana")
    return lambda: ana.post("/api/institutions", json={"cnpj": "60979457000111", **CONTACT})


def interest(world: World) -> Send:
    ana = world.manager("Ana")
    institution = world.institution(ana, "60979457000111")
    need = world.need(ana, institution["id"], "Ração")
    maria = world.donor("Maria")
    return lambda: maria.post(f"/api/needs/{need['id']}/intents")


@pytest.mark.parametrize(
    "race",
    [
        Race(
            manager_signup,
            get_user_repository,
            LateUsers,
            "Já existe um usuário cadastrado com o e-mail ana@exemplo.com.",
            Counter(),
            {User: 1},
        ),
        Race(
            registration,
            get_institution_repository,
            LateInstitutions,
            "Já existe uma instituição cadastrada com o CNPJ 60979457000111.",
            Counter({("cnpja", "60979457000111"): 2, ("awesomeapi", "04027000"): 2}),
            {Institution: 1},
        ),
        Race(
            interest,
            get_intent_repository,
            LateIntents,
            "Já existe um interesse ativo seu nesta necessidade.",
            Counter(),
            {DonationIntent: 1, Notification: 1},
        ),
    ],
    ids=["e-mail", "CNPJ", "active interest"],
)
def test_a_duplicate_that_slips_past_the_check_answers_409(world: World, race: Race) -> None:
    send = race.ready(world)

    def late_repository(session: Annotated[Session, Depends(get_db_session)]) -> Repository:
        return race.late(session)

    with world.apis.counting() as asked:
        first = send()
        app.dependency_overrides[race.dependency] = late_repository
        second = send()

    assert first.status_code == 201, first.text
    assert [second.status_code, second.json()] == [409, {"detail": race.detail}]
    assert asked == race.asked
    assert {model: world.count(model) for model in race.rows} == race.rows
