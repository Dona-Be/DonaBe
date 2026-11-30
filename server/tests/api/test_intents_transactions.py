from typing import Annotated

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from psycopg.errors import LockNotAvailable
from sqlalchemy import Engine, func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from src.api.dependencies import get_intent_event_publisher, get_notification_repository
from src.domain.enums import DonationIntentStatus
from src.models.donation_intent import DonationIntent
from src.models.notification import Notification
from src.repositories.notifications import NotificationRepository
from src.services.intent_events import IntentEvent, IntentEventPublisher, IntentObserver
from tests.models.helpers import owned_intent, save_need


class FailingObserver(IntentObserver):
    def update(self, event: IntentEvent) -> None:
        raise RuntimeError(event.type)


class LockProbe(IntentObserver):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        self.error: BaseException | None = None

    def update(self, event: IntentEvent) -> None:
        query = select(DonationIntent).where(DonationIntent.id == event.intent.id)
        with Session(self._engine) as other:
            try:
                other.execute(query.with_for_update(nowait=True))
            except OperationalError as error:
                self.error = error.orig


def also_publish_to(client: TestClient, observer: IntentObserver) -> None:
    def publisher(
        notifications: Annotated[NotificationRepository, Depends(get_notification_repository)],
    ) -> IntentEventPublisher:
        # The real observers add their notifications before this one runs.
        publisher = get_intent_event_publisher(notifications)
        publisher.attach(observer)
        return publisher

    client.app.dependency_overrides[get_intent_event_publisher] = publisher


def count(db_session: Session, model: type[DonationIntent | Notification]) -> int:
    return db_session.scalar(select(func.count()).select_from(model)) or 0


def test_a_failed_notification_does_not_register_the_interest(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)
    also_publish_to(donor_client, FailingObserver())

    with pytest.raises(RuntimeError):
        donor_client.post(f"/api/needs/{need.id}/intents")

    assert count(db_session, DonationIntent) == 0
    assert count(db_session, Notification) == 0


def test_a_failed_notification_does_not_change_the_status(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.REGISTERED)
    also_publish_to(manager_client, FailingObserver())

    with pytest.raises(RuntimeError):
        manager_client.post(f"/api/intents/{intent.id}/contact")

    db_session.refresh(intent)
    assert intent.status is DonationIntentStatus.REGISTERED
    assert intent.contacted_at is None
    assert count(db_session, Notification) == 0


def test_a_status_change_keeps_the_intent_locked_until_it_is_saved(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.REGISTERED)
    probe = LockProbe(db_session.get_bind())
    publisher = IntentEventPublisher()
    publisher.attach(probe)
    # Without notifications, no flush locks the row before the probe runs.
    manager_client.app.dependency_overrides[get_intent_event_publisher] = lambda: publisher

    response = manager_client.post(f"/api/intents/{intent.id}/contact")

    assert response.status_code == 200
    assert isinstance(probe.error, LockNotAvailable)
