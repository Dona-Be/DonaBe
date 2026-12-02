import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus
from src.models.donation_intent import DonationIntent
from tests.api.helpers import INTENT_MANAGERS_ONLY
from tests.models.helpers import register_intent, save_donor, save_need

FUTURE = {"scheduled_for": "2030-01-15T10:00:00Z"}


def test_intent_endpoints_require_authentication(client: TestClient) -> None:
    responses = [
        client.post("/api/needs/1/intents"),
        client.get("/api/intents/me"),
        client.get("/api/institutions/1/intents"),
        client.post("/api/intents/1/contact"),
        client.post("/api/intents/1/schedule", json=FUTURE),
        client.post("/api/intents/1/deliver"),
        client.post("/api/intents/1/receive"),
        client.post("/api/intents/1/cancel"),
    ]

    assert [response.status_code for response in responses] == [401] * len(responses)


def test_only_donors_register_interests(manager_client: TestClient) -> None:
    response = manager_client.post("/api/needs/1/intents")

    assert response.status_code == 403
    assert response.json() == {"detail": "Acesso permitido apenas para doadores."}


@pytest.mark.parametrize("action", ["contact", "schedule", "receive"])
def test_donors_cannot_take_manager_steps(
    donor_client: TestClient, intent: DonationIntent, action: str
) -> None:
    response = donor_client.post(f"/api/intents/{intent.id}/{action}", json=FUTURE)

    assert response.status_code == 403
    assert response.json() == {"detail": "Acesso permitido apenas para gestores."}


@pytest.mark.parametrize(
    ("action", "initial_status"),
    [
        ("contact", DonationIntentStatus.REGISTERED),
        ("schedule", DonationIntentStatus.IN_CONTACT),
        ("receive", DonationIntentStatus.DELIVERED),
        ("cancel", DonationIntentStatus.REGISTERED),
    ],
)
def test_a_manager_cannot_act_on_another_institution_interest(
    manager_client: TestClient,
    db_session: Session,
    action: str,
    initial_status: DonationIntentStatus,
) -> None:
    donor = save_donor(db_session, "doador@exemplo.com")
    intent = register_intent(db_session, save_need(db_session), donor, initial_status)

    response = manager_client.post(f"/api/intents/{intent.id}/{action}", json=FUTURE)

    assert response.status_code == 404
    assert response.json() == {"detail": "Intenção de doação não encontrada."}
    db_session.refresh(intent)
    assert intent.status is initial_status


@pytest.mark.parametrize(
    ("action", "initial_status"),
    [
        ("deliver", DonationIntentStatus.DELIVERY_SCHEDULED),
        ("cancel", DonationIntentStatus.REGISTERED),
    ],
)
def test_a_donor_cannot_act_on_another_donor_interest(
    donor_client: TestClient,
    db_session: Session,
    action: str,
    initial_status: DonationIntentStatus,
) -> None:
    other = save_donor(db_session, "outra@exemplo.com")
    intent = register_intent(db_session, save_need(db_session), other, initial_status)

    response = donor_client.post(f"/api/intents/{intent.id}/{action}")

    assert response.status_code == 404
    assert response.json() == {"detail": "Intenção de doação não encontrada."}
    db_session.refresh(intent)
    assert intent.status is initial_status


def test_a_manager_cannot_list_another_institution_interests(
    manager_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)

    response = manager_client.get(f"/api/institutions/{need.institution_id}/intents")

    assert response.status_code == 403
    assert response.json() == {"detail": INTENT_MANAGERS_ONLY}


@pytest.mark.parametrize(
    ("path", "detail"),
    [
        ("/api/needs/999/intents", "Necessidade não encontrada."),
        ("/api/intents/999/cancel", "Intenção de doação não encontrada."),
    ],
)
def test_a_missing_need_or_interest_returns_not_found(
    donor_client: TestClient, path: str, detail: str
) -> None:
    response = donor_client.post(path)

    assert response.status_code == 404
    assert response.json() == {"detail": detail}


def test_listing_a_missing_institution_returns_not_found(manager_client: TestClient) -> None:
    response = manager_client.get("/api/institutions/999/intents")

    assert response.status_code == 404
    assert response.json() == {"detail": "Instituição não encontrada."}
