import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus, NeedStatus, NotificationType, Verdict
from src.models.user import Donor
from tests.models.helpers import notices, owned_need, register_intent, save_donor, save_need


def test_the_donor_registers_an_interest_and_lists_it_with_the_institution(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)

    response = donor_client.post(
        f"/api/needs/{need.id}/intents", json={"message": " Posso entregar nesta semana. "}
    )

    assert response.status_code == 201
    [intent] = donor_client.get("/api/intents/me").json()
    assert intent["id"] == response.json()["id"]
    assert intent["need_id"] == need.id
    assert intent["need_title"] == need.title
    assert intent["status"] == "registered"
    assert intent["message"] == "Posso entregar nesta semana."
    assert intent["institution"] == {
        "id": need.institution_id,
        "legal_name": "Associação Amigos dos Animais",
        "trade_name": None,
    }
    assert notices(db_session, need.institution.manager_id) == [
        (NotificationType.INTENT_REGISTERED, "Maria quer doar para a necessidade Ração.")
    ]


def test_an_active_interest_cannot_be_repeated(
    donor_client: TestClient, donor: Donor, db_session: Session
) -> None:
    need = save_need(db_session)
    register_intent(db_session, need, donor, DonationIntentStatus.DELIVERED)

    response = donor_client.post(f"/api/needs/{need.id}/intents")

    assert response.status_code == 409
    assert response.json() == {"detail": "Já existe uma intenção ativa para esta necessidade."}


def test_a_cancelled_interest_can_be_registered_again(
    donor_client: TestClient, donor: Donor, db_session: Session
) -> None:
    need = save_need(db_session)
    register_intent(db_session, need, donor, DonationIntentStatus.CANCELLED)

    response = donor_client.post(f"/api/needs/{need.id}/intents")

    assert response.status_code == 201


def test_a_blank_message_is_saved_as_none(donor_client: TestClient, db_session: Session) -> None:
    need = save_need(db_session)

    response = donor_client.post(f"/api/needs/{need.id}/intents", json={"message": "   "})

    assert response.status_code == 201
    assert response.json()["message"] is None


def test_a_message_with_nul_is_refused(donor_client: TestClient, db_session: Session) -> None:
    need = save_need(db_session)

    response = donor_client.post(f"/api/needs/{need.id}/intents", json={"message": "a\x00b"})

    assert response.status_code == 422


@pytest.mark.parametrize("status", [NeedStatus.FULFILLED, NeedStatus.CLOSED])
def test_a_need_no_longer_open_refuses_a_new_interest(
    donor_client: TestClient, db_session: Session, status: NeedStatus
) -> None:
    need = save_need(db_session)
    need.status = status
    db_session.commit()

    response = donor_client.post(f"/api/needs/{need.id}/intents")

    assert response.status_code == 422
    assert response.json() == {
        "detail": "A necessidade não está aberta para receber intenções de doação."
    }


@pytest.mark.parametrize("verdict", [Verdict.INACTIVE, Verdict.UNLIKELY])
def test_an_institution_hidden_from_the_search_refuses_a_new_interest(
    donor_client: TestClient, db_session: Session, verdict: Verdict
) -> None:
    need = save_need(db_session)
    need.institution.verdict = verdict
    db_session.commit()

    response = donor_client.post(f"/api/needs/{need.id}/intents")

    assert response.status_code == 404
    assert response.json() == {"detail": "Instituição não encontrada."}
    assert donor_client.get("/api/intents/me").json() == []


def test_the_donor_lists_only_their_own_interests_newest_first(
    donor_client: TestClient, donor: Donor, db_session: Session
) -> None:
    need = save_need(db_session)
    first = register_intent(db_session, need, donor, DonationIntentStatus.CANCELLED)
    register_intent(db_session, need, save_donor(db_session, "outra@exemplo.com"))
    second = register_intent(db_session, need, donor)

    response = donor_client.get("/api/intents/me")

    assert response.status_code == 200
    assert [intent["id"] for intent in response.json()] == [second.id, first.id]


def test_the_manager_lists_the_institution_interests_by_status(
    manager_client: TestClient, db_session: Session
) -> None:
    need = owned_need(db_session)
    registered = register_intent(db_session, need, save_donor(db_session, "um@exemplo.com"))
    in_contact = register_intent(
        db_session,
        need,
        save_donor(db_session, "dois@exemplo.com"),
        DonationIntentStatus.IN_CONTACT,
    )
    register_intent(db_session, save_need(db_session), save_donor(db_session, "tres@exemplo.com"))
    path = f"/api/institutions/{need.institution_id}/intents"

    all_intents = manager_client.get(path)
    filtered = manager_client.get(path, params={"status": "in_contact"})

    assert all_intents.status_code == 200
    assert [intent["id"] for intent in all_intents.json()] == [in_contact.id, registered.id]
    assert [intent["id"] for intent in filtered.json()] == [in_contact.id]
