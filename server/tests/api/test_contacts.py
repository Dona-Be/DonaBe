import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.api.helpers import INSTITUTION_NAME, INSTITUTION_PHONE
from tests.models.helpers import new_institution, save_need


def institution_contact(institution_id: int) -> str:
    return f"/api/institutions/{institution_id}/contact"


def test_a_donor_gets_the_institution_contact(
    donor_client: TestClient, db_session: Session
) -> None:
    need = save_need(db_session)
    need.institution.phone = INSTITUTION_PHONE
    need.institution.manager.name = "Ana"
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
    need.institution.manager.name = "Ana"
    db_session.commit()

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


@pytest.mark.parametrize(
    "path",
    [
        "/api/institutions/0/contact",
        "/api/institutions/1/contact?need_id=0",
        f"/api/institutions/1/contact?need_id={2**31}",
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
