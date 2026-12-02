# a failing notification left half a change saved
from typing import Annotated

import pytest
from fastapi import Depends
from sqlalchemy import select

from src.api.dependencies import get_intent_event_publisher, get_notification_repository
from src.domain.enums import DonationIntentStatus, Verdict
from src.main import app
from src.models.donation_intent import DonationIntent
from src.models.notification import Notification
from src.models.user import Manager
from src.repositories.notifications import NotificationRepository
from src.services.intent_events import IntentEvent, IntentEventPublisher, IntentObserver
from tests.support.rows import InstitutionRow, institution_of, intent_of, maria_at, open_need
from tests.support.world import World

ABRIGO = InstitutionRow("Abrigo Amigo", "40000001000100", 3, Verdict.NONPROFIT)


class FailingObserver(IntentObserver):
    def update(self, event: IntentEvent) -> None:
        raise RuntimeError(event.type)


def also_publish_to(observer: IntentObserver) -> None:
    def publisher(
        notifications: Annotated[NotificationRepository, Depends(get_notification_repository)],
    ) -> IntentEventPublisher:
        # the real observers add their notifications before this one runs
        publisher = get_intent_event_publisher(notifications)
        publisher.attach(observer)
        return publisher

    app.dependency_overrides[get_intent_event_publisher] = publisher


def ration(world: World, *, with_intent: bool) -> dict[str, int]:
    # the open need of Ana and, when asked, the registered intent of Maria
    with world.session() as db:
        ana = db.scalars(select(Manager)).one()
        need = open_need(db, institution_of(db, ana, ABRIGO))
        maria = maria_at(db, 3)
        if not with_intent:
            return {"need": need.id}
        return {"need": need.id, "intent": intent_of(db, need, maria).id}


@pytest.mark.parametrize(
    ("actor", "path", "intents"),
    [
        ("Maria", "/api/needs/{need}/intents", []),
        ("Ana", "/api/intents/{intent}/contact", [(DonationIntentStatus.REGISTERED, None)]),
    ],
    ids=["registering an interest", "contacting the donor"],
)
def test_a_failed_notification_saves_nothing(
    world: World, actor: str, path: str, intents: list[tuple[DonationIntentStatus, None]]
) -> None:
    clients = {"Ana": world.manager("Ana")}
    ids = ration(world, with_intent=bool(intents))
    clients["Maria"] = world.login("Maria")
    also_publish_to(FailingObserver())
    url = path.format(**ids)

    with pytest.raises(RuntimeError):
        clients[actor].post(url)

    with world.session() as db:
        saved = db.execute(select(DonationIntent.status, DonationIntent.contacted_at)).all()
    assert [[tuple(row) for row in saved], world.count(Notification)] == [intents, 0]
