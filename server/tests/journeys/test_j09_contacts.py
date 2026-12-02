from types import SimpleNamespace as Story
from typing import Any

import pytest
from fastapi.testclient import TestClient as Client

from tests.support.world import World, reason

AMIGOS = "20000001000143"
CONTACT = "/api/institutions/1/contact"
NO_INTENT = "Intenção de doação não encontrada."
NEED = "Ração"
TO_INSTITUTION = {
    "recipient_name": "Amigos dos Animais",
    "phone": "551132654321",
    "message": "Olá, Amigos dos Animais! Sou Maria e registrei no DonaBe meu interesse em doar "
    f"para a necessidade {NEED}.",
}
TO_DONOR = {
    "recipient_name": "Maria",
    "phone": "5511987654321",
    "message": "Olá, Maria! Aqui é Ana, da instituição Amigos dos Animais. Vi no DonaBe seu "
    f"interesse em doar para a necessidade {NEED}.",
}
NEEDS = [
    ("coleiras", [404, "Necessidade não encontrada."]),
    ("2147483648", [422, ["less_than_equal", ["query", "need_id"]]]),
]
SIDES = [("maria", TO_INSTITUTION), ("ana", TO_DONOR)]


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def maria(world: World) -> Client:
    return world.donor("Maria", phone="(11) 98765-4321")


@pytest.fixture(scope="module")
def joana(world: World) -> Client:
    return world.donor("Joana", "04027-000")


@pytest.fixture(scope="module", autouse=True)
def cast(world: World, story: Story, ana: Client, maria: Client, joana: Client) -> None:
    details = {"trade_name": "Amigos dos Animais", "phone": "1132654321"}
    world.institution(ana, AMIGOS, **details)
    story.racao = world.need(ana, 1, NEED)["id"]
    story.coleiras = world.need(ana, 1, "Coleiras")["id"]
    assert ana.post(f"/api/needs/{story.coleiras}/fulfill").status_code == 200


@pytest.fixture(scope="module")
def interest(story: Story, maria: Client) -> None:
    # the interest B09-03 reads from both sides and B09-04 cancels
    response = maria.post(f"/api/needs/{story.racao}/intents")
    assert response.status_code == 201, response.text
    story.intent = response.json()["id"]


@pytest.fixture(scope="module")
def brunos(world: World, story: Story) -> None:
    # Bruno signs up last, so his ids are the greatest
    bruno = world.manager("Bruno")
    world.institution(bruno, "60979457000111")
    story.fraldas = world.need(bruno, 2, "Fraldas")["id"]


def test_donor_gets_the_institution_whatsapp_for_an_open_need(maria: Client, story: Story) -> None:
    response = maria.get(CONTACT, params={"need_id": story.racao})
    greeting = "Olá, Amigos dos Animais! Sou Maria e vi no DonaBe a necessidade Ração."
    expected = {**TO_INSTITUTION, "message": f"{greeting} Como posso ajudar?"}
    assert [response.status_code, response.json()] == [200, expected]


@pytest.mark.parametrize(("need", "expected"), NEEDS)
def test_contact_needs_an_open_need(
    maria: Client, story: Story, need: str, expected: list[Any]
) -> None:
    # a name kept in the story, or a literal id
    response = maria.get(CONTACT, params={"need_id": getattr(story, need, need)})
    assert [response.status_code, reason(response)] == expected


@pytest.mark.usefixtures("interest")
@pytest.mark.parametrize(("reader", "expected"), SIDES)
def test_each_side_of_an_interest_gets_the_other_contact(
    request: pytest.FixtureRequest, story: Story, reader: str, expected: dict[str, str]
) -> None:
    response = request.getfixturevalue(reader).get(f"/api/intents/{story.intent}/contact")
    assert [response.status_code, response.json()] == [200, expected]


def test_a_cancelled_interest_hides_only_the_donor_phone(
    ana: Client, maria: Client, story: Story
) -> None:
    assert maria.post(f"/api/intents/{story.intent}/cancel").status_code == 200
    by_ana, by_maria = (
        client.get(f"/api/intents/{story.intent}/contact").json() for client in (ana, maria)
    )
    assert [by_ana, by_maria] == [{**TO_DONOR, "phone": None}, TO_INSTITUTION]


def test_only_the_participants_get_an_interest_contact(joana: Client, story: Story) -> None:
    answers = [joana.get(f"/api/intents/{number}/contact") for number in (story.intent, 999)]
    shown = [[answer.status_code, answer.json()] for answer in answers]
    assert shown == [[404, {"detail": NO_INTENT}]] * 2


@pytest.mark.usefixtures("brunos")
def test_contact_needs_a_need_of_that_institution(maria: Client, story: Story) -> None:
    response = maria.get("/api/institutions/2/contact", params={"need_id": story.racao})
    assert response.status_code == 404
    assert response.json() == {"detail": "Necessidade não encontrada."}


@pytest.mark.usefixtures("brunos")
def test_a_manager_of_another_institution_gets_no_interest_contact(
    ana: Client, joana: Client, story: Story
) -> None:
    registered = joana.post(f"/api/needs/{story.fraldas}/intents")
    response = ana.get(f"/api/intents/{registered.json()['id']}/contact")
    shown = [registered.status_code, response.status_code, response.json()]
    assert shown == [201, 404, {"detail": NO_INTENT}]
