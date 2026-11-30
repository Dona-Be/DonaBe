import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus, NotificationType
from src.models.user import Donor
from tests.models.helpers import notices, owned_intent, register_intent, save_need

CANCELLED = NotificationType.INTENT_CANCELLED


@pytest.mark.parametrize(
    "initial_status",
    [
        DonationIntentStatus.REGISTERED,
        DonationIntentStatus.IN_CONTACT,
        DonationIntentStatus.DELIVERY_SCHEDULED,
    ],
)
def test_the_donor_cancels_before_the_delivery_and_the_manager_is_notified(
    donor_client: TestClient,
    donor: Donor,
    db_session: Session,
    initial_status: DonationIntentStatus,
) -> None:
    need = save_need(db_session)
    intent = register_intent(db_session, need, donor, initial_status)

    response = donor_client.post(f"/api/intents/{intent.id}/cancel")

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert response.json()["cancelled_by"] == "donor"
    assert notices(db_session, need.institution.manager_id) == [
        (CANCELLED, "Maria cancelou a doação para a necessidade Ração.")
    ]


def test_the_manager_cancels_and_the_donor_is_notified(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = owned_intent(db_session, DonationIntentStatus.IN_CONTACT)

    response = manager_client.post(f"/api/intents/{intent.id}/cancel")

    assert response.status_code == 200
    assert response.json()["cancelled_by"] == "manager"
    assert notices(db_session, intent.donor_id) == [
        (CANCELLED, "Sua doação para a necessidade Ração mudou para Cancelada.")
    ]


@pytest.mark.parametrize(
    "initial_status",
    [
        DonationIntentStatus.DELIVERED,
        DonationIntentStatus.RECEIVED,
        DonationIntentStatus.CANCELLED,
    ],
)
def test_the_donor_cannot_cancel_a_delivered_or_finished_intent(
    donor_client: TestClient,
    donor: Donor,
    db_session: Session,
    initial_status: DonationIntentStatus,
) -> None:
    need = save_need(db_session)
    intent = register_intent(db_session, need, donor, initial_status)

    response = donor_client.post(f"/api/intents/{intent.id}/cancel")

    assert response.status_code == 409
    assert response.json() == {
        "detail": "Não é possível fazer essa mudança de status na intenção de doação."
    }
    db_session.refresh(intent)
    assert intent.status is initial_status
    assert notices(db_session, need.institution.manager_id) == []
