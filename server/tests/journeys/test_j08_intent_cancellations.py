from types import SimpleNamespace as Story
from typing import Any

import pytest
from fastapi.testclient import TestClient as Client

from src.models.notification import Notification
from tests.support.dates import tomorrow_at_10_brt
from tests.support.intents import INVALID, said, status_of
from tests.support.world import World

AMIGOS, ME = "20000001000143", "/api/intents/me"
MANAGER_ONLY = "Apenas o gestor da instituição pode acessar as intenções de doação dela."
NOT_FOUND = "Intenção de doação não encontrada."
STRANGERS = [
    ("bruno", "post", "/api/intents/{}/cancel", 404, NOT_FOUND),
    ("bruno", "get", "/api/institutions/1/intents", 403, MANAGER_ONLY),
    ("joana", "post", "/api/intents/{}/cancel", 404, NOT_FOUND),
]
# Ana and Maria signed up before Bruno and Joana, so their ids are lower
EARLIER = [
    ("ana", "get", "/api/institutions/2/intents", 403, MANAGER_ONLY),
    ("maria", "post", "/api/intents/{}/cancel", 404, NOT_FOUND),
]


def register(donor: Client, need_id: int) -> int:
    response = donor.post(f"/api/needs/{need_id}/intents")
    assert response.status_code == 201, response.text
    return response.json()["id"]


def move(client: Client, intent_id: int, action: str, **body: str) -> dict[str, Any]:
    response = client.post(f"/api/intents/{intent_id}/{action}", json=body or None)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def bruno(world: World) -> Client:
    return world.manager("Bruno")


@pytest.fixture(scope="module")
def maria(world: World) -> Client:
    return world.donor("Maria", causes=["animals"])


@pytest.fixture(scope="module")
def joana(world: World) -> Client:
    return world.donor("Joana", "04027-000", ["animals"])


@pytest.fixture(scope="module", autouse=True)
def cast(world: World, story: Story, ana: Client, maria: Client, joana: Client) -> None:
    world.institution(ana, AMIGOS)
    story.racao = world.need(ana, 1, "Ração")["id"]
    story.maria_intent = register(maria, story.racao)
    story.joana_intent = register(joana, story.racao)
    move(ana, story.maria_intent, "contact")
    when = {"scheduled_for": tomorrow_at_10_brt().isoformat()}
    move(ana, story.maria_intent, "schedule", **when)


@pytest.fixture(scope="module")
def brunos(world: World, bruno: Client) -> None:
    # the institution of Bruno that B08-06 asks about
    world.institution(bruno, "60979457000111")


@pytest.mark.parametrize("row", STRANGERS)
def test_strangers_cannot_touch_an_interest(
    world: World, request: pytest.FixtureRequest, story: Story, row: tuple[str, str, str, int, str]
) -> None:
    who, method, path, status, detail = row
    client: Client = request.getfixturevalue(who)
    response = getattr(client, method)(path.format(story.maria_intent))
    assert [response.status_code, response.json()] == [status, {"detail": detail}]
    assert status_of(world, story.maria_intent) == "delivery_scheduled"


def test_the_donor_cancels_until_the_delivery_and_the_manager_is_notified(
    ana: Client, maria: Client, story: Story
) -> None:
    cancelled = move(maria, story.maria_intent, "cancel")
    assert [cancelled["status"], cancelled["cancelled_by"]] == ["cancelled", "donor"]
    assert cancelled["cancelled_at"] is not None
    assert said(ana) == ["intent_cancelled", "Maria cancelou a doação para a necessidade Ração."]


def test_a_cancelled_interest_can_be_registered_again(maria: Client, story: Story) -> None:
    story.maria_second_intent = register(maria, story.racao)
    mine = [[intent["id"], intent["status"]] for intent in maria.get(ME).json()]
    older = [story.maria_intent, "cancelled"]
    assert mine == [[story.maria_second_intent, "registered"], older]


def test_the_manager_cancels_and_the_donor_is_notified(
    ana: Client, joana: Client, story: Story
) -> None:
    cancelled = move(ana, story.joana_intent, "cancel")
    assert [cancelled["status"], cancelled["cancelled_by"]] == ["cancelled", "manager"]
    expected = "Sua doação para a necessidade Ração mudou para Cancelada."
    assert said(joana) == ["intent_cancelled", expected]


def test_a_delivered_interest_cannot_be_cancelled(
    world: World, ana: Client, maria: Client, story: Story
) -> None:
    move(ana, story.maria_second_intent, "contact")
    when = {"scheduled_for": tomorrow_at_10_brt().isoformat()}
    move(ana, story.maria_second_intent, "schedule", **when)
    move(maria, story.maria_second_intent, "deliver")
    before = world.count(Notification)
    response = maria.post(f"/api/intents/{story.maria_second_intent}/cancel")
    assert [response.status_code, response.json()] == [409, {"detail": INVALID}]
    assert status_of(world, story.maria_second_intent) == "delivered"
    assert world.count(Notification) == before


@pytest.mark.usefixtures("brunos")
@pytest.mark.parametrize("row", EARLIER)
def test_strangers_who_signed_up_first_cannot_touch_an_interest_either(
    world: World, request: pytest.FixtureRequest, story: Story, row: tuple[str, str, str, int, str]
) -> None:
    who, method, path, status, detail = row
    client: Client = request.getfixturevalue(who)
    response = getattr(client, method)(path.format(story.joana_intent))
    assert [response.status_code, response.json()] == [status, {"detail": detail}]
    assert status_of(world, story.joana_intent) == "cancelled"
