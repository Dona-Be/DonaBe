# simultaneous changes to one need or one intent
from typing import Annotated, Any

from fastapi import Depends
from psycopg.errors import LockNotAvailable
from sqlalchemy import Select, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from src.api.dependencies import get_db_session, get_intent_event_publisher, get_need_repository
from src.core.database import engine
from src.domain.enums import Verdict
from src.main import app
from src.models.donation_intent import DonationIntent
from src.models.need import Need
from src.models.user import Manager
from src.repositories.needs import NeedRepository, SqlAlchemyNeedRepository
from src.services.intent_events import IntentEvent, IntentEventPublisher, IntentObserver
from tests.support.rows import InstitutionRow, institution_of, intent_of, maria_at, open_need
from tests.support.world import World

ABRIGO = InstitutionRow("Abrigo Amigo", "40000001000100", 3, Verdict.NONPROFIT)


class LockProbe(IntentObserver):
    # locks the row from another session, as a second request would
    def __init__(self) -> None:
        self.error: BaseException | None = None

    def lock(self, query: Select[Any]) -> None:
        with Session(engine) as other:
            try:
                other.execute(query.with_for_update(nowait=True))
            except OperationalError as error:
                self.error = error.orig

    def update(self, event: IntentEvent) -> None:
        self.lock(select(DonationIntent).where(DonationIntent.id == event.intent.id))


class ProbedNeeds(SqlAlchemyNeedRepository):
    def __init__(self, session: Session, probe: LockProbe) -> None:
        super().__init__(session)
        self._probe = probe

    def save(self, need: Need) -> None:
        self._probe.lock(select(Need).where(Need.id == need.id))
        super().save(need)


def ration_with_an_intent(world: World) -> tuple[int, int]:
    # the open need of Ana and the registered intent of Maria
    with world.session() as db:
        ana = db.scalars(select(Manager)).one()
        need = open_need(db, institution_of(db, ana, ABRIGO))
        intent = intent_of(db, need, maria_at(db, 3))
        return need.id, intent.id


def test_closing_a_need_keeps_it_locked_until_saved(world: World) -> None:
    ana = world.manager("Ana")
    need_id, _ = ration_with_an_intent(world)
    probe = LockProbe()

    def needs(session: Annotated[Session, Depends(get_db_session)]) -> NeedRepository:
        return ProbedNeeds(session, probe)

    app.dependency_overrides[get_need_repository] = needs

    response = ana.post(f"/api/needs/{need_id}/close")

    assert response.status_code == 200
    assert isinstance(probe.error, LockNotAvailable)


def test_an_intent_status_change_keeps_it_locked_until_saved(world: World) -> None:
    ana = world.manager("Ana")
    _, intent_id = ration_with_an_intent(world)
    probe = LockProbe()
    publisher = IntentEventPublisher()
    publisher.attach(probe)
    # without the real observers, no flush locks the row before the probe runs
    app.dependency_overrides[get_intent_event_publisher] = lambda: publisher

    response = ana.post(f"/api/intents/{intent_id}/contact")

    assert response.status_code == 200
    assert isinstance(probe.error, LockNotAvailable)
