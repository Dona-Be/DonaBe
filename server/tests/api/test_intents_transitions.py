from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus, NeedStatus, NotificationType
from src.models.user import Donor
from tests.models.helpers import notices, owned_intent, register_intent, save_need

STATUS_CHANGED = NotificationType.INTENT_STATUS_CHANGED
CHANGED_TO = "Sua doação para a necessidade Ração mudou para {}."


def test_the_manager_contacts_and_schedules_and_the_donor_is_notified(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.REGISTERED)

    contacted = manager_client.post(f"/api/intents/{intent.id}/contact")
    body = {"scheduled_for": "2030-01-15T10:00:00-03:00"}
    scheduled = manager_client.post(f"/api/intents/{intent.id}/schedule", json=body)

    assert contacted.status_code == 200
    assert contacted.json()["status"] == "in_contact"
    assert contacted.json()["contacted_at"] is not None
    assert scheduled.status_code == 200
    assert scheduled.json()["status"] == "delivery_scheduled"
    scheduled_for = datetime.fromisoformat(scheduled.json()["scheduled_for"])
    assert scheduled_for == datetime(2030, 1, 15, 13, tzinfo=UTC)
    assert notices(db_session, intent.donor_id) == [
        (STATUS_CHANGED, CHANGED_TO.format("Em contato")),
        (STATUS_CHANGED, CHANGED_TO.format("Entrega agendada para 15/01/2030 às 10:00")),
    ]


@pytest.mark.parametrize(
    ("body", "status_code"),
    [
        ({"scheduled_for": "2020-01-01T10:00:00Z"}, 409),
        ({"scheduled_for": "2030-01-15T10:00:00"}, 422),
        ({"scheduled_for": "9999-12-31T23:00:00-05:00"}, 422),
        ({"date": "2030-01-15T10:00:00Z"}, 422),
    ],
    ids=["past", "no time zone", "after 9999 in UTC", "old date field"],
)
def test_the_manager_cannot_schedule_an_invalid_date(
    manager_client: TestClient, db_session: Session, body: dict[str, str], status_code: int
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.IN_CONTACT)

    response = manager_client.post(f"/api/intents/{intent.id}/schedule", json=body)

    assert response.status_code == status_code
    db_session.refresh(intent)
    assert intent.status is DonationIntentStatus.IN_CONTACT


def test_the_donor_marks_the_delivery_and_the_manager_is_notified(
    donor_client: TestClient, donor: Donor, db_session: Session
) -> None:
    need = save_need(db_session)
    intent = register_intent(db_session, need, donor, DonationIntentStatus.DELIVERY_SCHEDULED)

    response = donor_client.post(f"/api/intents/{intent.id}/deliver")

    assert response.status_code == 200
    assert response.json()["status"] == "delivered"
    assert response.json()["delivered_at"] is not None
    message = "Maria marcou como entregue a doação para a necessidade Ração."
    assert notices(db_session, need.institution.manager_id) == [
        (NotificationType.INTENT_DELIVERED, message)
    ]


def test_the_manager_confirms_the_receipt_and_the_donor_is_notified(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.DELIVERED)

    response = manager_client.post(f"/api/intents/{intent.id}/receive")

    assert response.status_code == 200
    assert response.json()["status"] == "received"
    assert response.json()["received_at"] is not None
    assert notices(db_session, intent.donor_id) == [(STATUS_CHANGED, CHANGED_TO.format("Recebida"))]
    db_session.refresh(intent.need)
    assert intent.need.status is NeedStatus.OPEN


@pytest.mark.parametrize(
    "initial_status",
    [
        DonationIntentStatus.REGISTERED,
        DonationIntentStatus.IN_CONTACT,
        DonationIntentStatus.DELIVERED,
    ],
)
def test_an_invalid_transition_returns_conflict(
    donor_client: TestClient,
    donor: Donor,
    db_session: Session,
    initial_status: DonationIntentStatus,
) -> None:
    intent = register_intent(db_session, save_need(db_session), donor, initial_status)

    response = donor_client.post(f"/api/intents/{intent.id}/deliver")

    assert response.status_code == 409
    assert response.json() == {
        "detail": "Não é possível fazer essa mudança de status na intenção de doação."
    }
    db_session.refresh(intent)
    assert intent.status is initial_status
