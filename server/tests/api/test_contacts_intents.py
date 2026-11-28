import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus
from src.models.donation_intent import DonationIntent
from src.models.user import Donor
from tests.api.helpers import INSTITUTION_NAME, INSTITUTION_PHONE
from tests.models.helpers import owned_need, register_intent, save_donor, save_need

DONOR_PHONE = "11987654321"
NOT_A_PARTICIPANT = "Apenas o doador e o gestor desta intenção podem ver o contato."


def intent_contact(intent: DonationIntent) -> str:
    return f"/api/intents/{intent.id}/contact"


def interest_of_joao(db_session: Session, phone: str | None) -> DonationIntent:
    donor = save_donor(db_session, "joao@exemplo.com")
    donor.name = "João"
    donor.phone = phone
    return register_intent(db_session, owned_need(db_session), donor)


def test_the_donor_of_an_interest_gets_the_institution_contact(
    donor_client: TestClient, intent: DonationIntent, db_session: Session
) -> None:
    intent.need.institution.phone = INSTITUTION_PHONE
    intent.need.institution.trade_name = "Amigos dos Animais"
    intent.need.institution.manager.name = "Ana"
    db_session.commit()

    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json() == {
        "recipient_name": "Amigos dos Animais",
        "phone": f"55{INSTITUTION_PHONE}",
        "message": (
            "Olá, Amigos dos Animais! Sou Maria e registrei no DonaBe meu interesse em doar "
            "para a necessidade Ração."
        ),
    }


def test_the_manager_of_an_interest_gets_the_donor_contact(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = interest_of_joao(db_session, DONOR_PHONE)

    response = manager_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json() == {
        "recipient_name": "João",
        "phone": f"55{DONOR_PHONE}",
        "message": (
            "Olá, João! Aqui é Maria, da instituição Associação Amigos dos Animais. Vi no DonaBe "
            "seu interesse em doar para a necessidade Ração."
        ),
    }


def test_the_donor_gets_an_empty_contact_when_the_institution_has_no_phone(
    donor_client: TestClient, intent: DonationIntent
) -> None:
    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json()["recipient_name"] == INSTITUTION_NAME
    assert response.json()["phone"] is None


def test_the_manager_gets_an_empty_contact_when_the_donor_has_no_phone(
    manager_client: TestClient, db_session: Session
) -> None:
    intent = interest_of_joao(db_session, None)

    response = manager_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json()["recipient_name"] == "João"
    assert response.json()["phone"] is None


@pytest.mark.parametrize(
    ("status", "phone"),
    [
        (status, None if status is DonationIntentStatus.CANCELLED else f"55{DONOR_PHONE}")
        for status in DonationIntentStatus
    ],
)
def test_only_a_cancelled_interest_hides_the_donor_phone(
    manager_client: TestClient, db_session: Session, status: DonationIntentStatus, phone: str | None
) -> None:
    intent = interest_of_joao(db_session, DONOR_PHONE)
    intent.status = status
    db_session.commit()

    response = manager_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json()["phone"] == phone


@pytest.mark.parametrize("status", [DonationIntentStatus.RECEIVED, DonationIntentStatus.CANCELLED])
def test_a_finished_interest_still_has_a_contact(
    donor_client: TestClient, donor: Donor, db_session: Session, status: DonationIntentStatus
) -> None:
    need = save_need(db_session)
    need.institution.phone = INSTITUTION_PHONE
    intent = register_intent(db_session, need, donor, status)

    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json()["phone"] == f"55{INSTITUTION_PHONE}"


def test_another_donor_cannot_get_the_contact_of_an_interest(
    donor_client: TestClient, db_session: Session
) -> None:
    other = save_donor(db_session, "outra@exemplo.com")
    intent = register_intent(db_session, save_need(db_session), other)

    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 403
    assert response.json() == {"detail": NOT_A_PARTICIPANT}


def test_another_manager_cannot_get_the_contact_of_an_interest(
    manager_client: TestClient, db_session: Session
) -> None:
    donor = save_donor(db_session, "doador@exemplo.com")
    intent = register_intent(db_session, save_need(db_session), donor)

    response = manager_client.get(intent_contact(intent))

    assert response.status_code == 403
    assert response.json() == {"detail": NOT_A_PARTICIPANT}


def test_a_missing_interest_has_no_contact(donor_client: TestClient) -> None:
    response = donor_client.get("/api/intents/999/contact")

    assert response.status_code == 404
    assert response.json() == {"detail": "Intenção de doação não encontrada."}
