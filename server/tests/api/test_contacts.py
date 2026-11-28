import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus
from src.models.donation_intent import DonationIntent
from src.models.user import Donor
from tests.models.helpers import (
    new_institution,
    owned_need,
    register_intent,
    save_donor,
    save_need,
)

INSTITUTION_NAME = "Associação Amigos dos Animais"
INSTITUTION_PHONE = "1132654321"
DONOR_PHONE = "11987654321"
NOT_A_PARTICIPANT = "Apenas o doador e o gestor desta intenção podem ver o contato."


def institution_contact(institution_id: int) -> str:
    return f"/api/institutions/{institution_id}/contact"


def intent_contact(intent: DonationIntent) -> str:
    return f"/api/intents/{intent.id}/contact"


def interest_of_joao(db_session: Session, phone: str | None) -> DonationIntent:
    donor = save_donor(db_session, "joao@exemplo.com")
    donor.name = "João"
    donor.phone = phone
    return register_intent(db_session, owned_need(db_session), donor)


def test_a_donor_gets_the_institution_contact(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)
    need.institution.phone = INSTITUTION_PHONE
    db_session.commit()

    response = donor_client.get(institution_contact(need.institution_id))

    assert response.status_code == 200
    assert response.json() == {
        "recipient_name": INSTITUTION_NAME,
        "phone": INSTITUTION_PHONE,
        "message": (
            "Olá, Associação Amigos dos Animais! Sou Maria e vi a página de vocês no DonaBe. "
            "Como posso ajudar?"
        ),
    }


def test_the_institution_is_called_by_its_trade_name(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)
    need.institution.trade_name = "Amigos dos Animais"
    db_session.commit()

    contact = donor_client.get(institution_contact(need.institution_id)).json()

    assert contact["recipient_name"] == "Amigos dos Animais"
    assert contact["message"].startswith("Olá, Amigos dos Animais!")


def test_the_institution_message_cites_the_need_asked_for(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)

    response = donor_client.get(
        institution_contact(need.institution_id), params={"need_id": need.id}
    )

    assert response.status_code == 200
    assert response.json()["message"] == (
        "Olá, Associação Amigos dos Animais! Sou Maria e vi no DonaBe a necessidade Ração. "
        "Como posso ajudar?"
    )


def test_a_need_missing_or_of_another_institution_is_not_found(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)
    other = new_institution(need.institution.manager)
    other.cnpj = "00000000000191"
    db_session.add(other)
    db_session.commit()

    responses = [
        donor_client.get(institution_contact(other.id), params={"need_id": need.id}),
        donor_client.get(institution_contact(need.institution_id), params={"need_id": 999}),
    ]

    assert [response.status_code for response in responses] == [404, 404]
    assert [response.json() for response in responses] == [
        {"detail": "Necessidade não encontrada."}
    ] * 2


def test_an_institution_without_phone_gives_an_empty_contact(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)

    response = donor_client.get(institution_contact(need.institution_id))

    assert response.status_code == 200
    assert response.json()["recipient_name"] == INSTITUTION_NAME
    assert response.json()["phone"] is None


def test_a_missing_institution_has_no_contact(donor_client: TestClient) -> None:
    response = donor_client.get(institution_contact(999))

    assert response.status_code == 404
    assert response.json() == {"detail": "Instituição não encontrada."}


def test_only_donors_get_an_institution_contact(manager_client: TestClient) -> None:
    response = manager_client.get(institution_contact(1))

    assert response.status_code == 403
    assert response.json() == {"detail": "Acesso permitido apenas para doadores."}


def test_the_donor_of_an_interest_gets_the_institution_contact(
    donor_client: TestClient, intent: DonationIntent, db_session: Session
) -> None:
    intent.need.institution.phone = INSTITUTION_PHONE
    db_session.commit()

    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json() == {
        "recipient_name": INSTITUTION_NAME,
        "phone": INSTITUTION_PHONE,
        "message": (
            "Olá, Associação Amigos dos Animais! Sou Maria e registrei no DonaBe meu interesse "
            "em doar para a necessidade Ração."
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
        "phone": DONOR_PHONE,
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


@pytest.mark.parametrize("status", [DonationIntentStatus.RECEIVED, DonationIntentStatus.CANCELLED])
def test_a_finished_interest_still_has_a_contact(
    donor_client: TestClient, donor: Donor, db_session: Session, status: DonationIntentStatus
) -> None:
    need = save_need(db_session)
    need.institution.phone = INSTITUTION_PHONE
    intent = register_intent(db_session, need, donor, status)

    response = donor_client.get(intent_contact(intent))

    assert response.status_code == 200
    assert response.json()["phone"] == INSTITUTION_PHONE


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
    donor.phone = DONOR_PHONE
    intent = register_intent(db_session, save_need(db_session), donor)

    response = manager_client.get(intent_contact(intent))

    assert response.status_code == 403
    assert response.json() == {"detail": NOT_A_PARTICIPANT}


def test_a_missing_interest_has_no_contact(donor_client: TestClient) -> None:
    response = donor_client.get("/api/intents/999/contact")

    assert response.status_code == 404
    assert response.json() == {"detail": "Intenção de doação não encontrada."}


@pytest.mark.parametrize(
    "path",
    [
        "/api/institutions/0/contact",
        "/api/institutions/1/contact?need_id=0",
        "/api/intents/0/contact",
    ],
)
def test_contacts_refuse_ids_out_of_range(donor_client: TestClient, path: str) -> None:
    response = donor_client.get(path)

    assert response.status_code == 422


@pytest.mark.parametrize("path", ["/api/institutions/1/contact", "/api/intents/1/contact"])
def test_contacts_require_a_logged_in_user(client: TestClient, path: str) -> None:
    response = client.get(path)

    assert response.status_code == 401
    assert response.json() == {"detail": "Você precisa entrar para continuar."}
