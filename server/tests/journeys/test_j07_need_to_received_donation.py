from datetime import UTC, datetime, timedelta
from types import SimpleNamespace as Story
from typing import Any

import pytest
from fastapi.testclient import TestClient as Client

from tests.support.companies import AMIGOS_NAME
from tests.support.dates import brt_day_text, tomorrow_at_10_brt
from tests.support.intents import INVALID, refusal, said, status_of
from tests.support.world import World

AMIGOS, ME = "20000001000143", "/api/intents/me"
ACTIVE = "Já existe um interesse ativo seu nesta necessidade."
NOT_OPEN = "A necessidade não está aberta para receber interesses."
CHANGED = "Sua doação para a necessidade Ração mudou para {}."
MESSAGES = [("a\x00b", 422, None, 0), ("   ", 201, "registered", 1)]
NEEDS = [("racao", 409, ACTIVE), ("coleiras", 422, NOT_OPEN)]
MISSING = [["missing", "Field required"], ["extra_forbidden", "Extra inputs are not permitted"]]
DATES = [
    ("past", [409, INVALID]),
    ("naive", [422, [["timezone_aware", "Input should have timezone info"]]]),
    ("old", [422, MISSING]),
]


def scheduled(kind: str) -> dict[str, str]:
    # built when the step runs, so tomorrow follows the clock
    tomorrow, past = tomorrow_at_10_brt(), datetime.now(UTC) - timedelta(minutes=1)
    return {
        "past": {"scheduled_for": past.strftime("%Y-%m-%dT%H:%M:%SZ")},
        "naive": {"scheduled_for": tomorrow.replace(tzinfo=None).isoformat()},
        "old": {"date": tomorrow.isoformat()},
    }[kind]


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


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
    story.coleiras = world.need(ana, 1, "Coleiras")["id"]
    assert ana.post(f"/api/needs/{story.coleiras}/close").status_code == 200


def test_the_donor_registers_an_interest(ana: Client, maria: Client, story: Story) -> None:
    body = {"message": " Posso entregar nesta semana. "}
    response = maria.post(f"/api/needs/{story.racao}/intents", json=body)
    interest = response.json()
    story.maria_intent = interest["id"]
    institution = {"id": 1, "legal_name": AMIGOS_NAME, "trade_name": None}
    shown = [response.status_code, interest["status"], interest["message"]]
    assert shown == [201, "registered", "Posso entregar nesta semana."]
    assert [interest["need_title"], interest["institution"]] == ["Ração", institution]
    assert maria.get(ME).json() == [interest]
    assert said(ana) == ["intent_registered", "Maria quer doar para a necessidade Ração."]
    assert ana.get("/api/notifications").json()[0]["read_at"] is None


@pytest.mark.parametrize("row", MESSAGES)
def test_interest_messages_are_cleaned_or_refused(
    joana: Client, story: Story, row: tuple[str, int, str | None, int]
) -> None:
    message, status, state, mine = row
    response = joana.post(f"/api/needs/{story.racao}/intents", json={"message": message})
    shown = [response.status_code, response.json().get("status"), response.json().get("message")]
    assert shown == [status, state, None]
    assert len(joana.get(ME).json()) == mine


def test_the_manager_contacts_the_donor(ana: Client, maria: Client, story: Story) -> None:
    response = ana.post(f"/api/intents/{story.maria_intent}/contact")
    assert [response.status_code, response.json()["status"]] == [200, "in_contact"]
    assert response.json()["contacted_at"] is not None
    assert said(maria) == ["intent_status_changed", CHANGED.format("Em contato")]


def test_the_manager_lists_interests_by_status(ana: Client, story: Story) -> None:
    response = ana.get("/api/institutions/1/intents", params={"status": "in_contact"})
    listed = [[intent["id"], intent["status"]] for intent in response.json()]
    assert [response.status_code, listed] == [200, [[story.maria_intent, "in_contact"]]]


@pytest.mark.parametrize(("kind", "expected"), DATES)
def test_the_delivery_date_must_be_a_future_moment_with_time_zone(
    world: World, ana: Client, story: Story, kind: str, expected: list[Any]
) -> None:
    response = ana.post(f"/api/intents/{story.maria_intent}/schedule", json=scheduled(kind))
    assert refusal(response) == expected
    assert status_of(world, story.maria_intent) == "in_contact"


def test_the_manager_schedules_the_delivery(ana: Client, maria: Client, story: Story) -> None:
    when = tomorrow_at_10_brt()
    body = {"scheduled_for": when.isoformat()}
    response = ana.post(f"/api/intents/{story.maria_intent}/schedule", json=body)
    stamp = datetime.fromisoformat(response.json()["scheduled_for"])
    assert [response.status_code, response.json()["status"]] == [200, "delivery_scheduled"]
    assert stamp == when.astimezone(UTC)
    status = f"Entrega agendada para {brt_day_text(when)} às 10:00"
    assert said(maria) == ["intent_status_changed", CHANGED.format(status)]


def test_the_donor_marks_the_delivery(ana: Client, maria: Client, story: Story) -> None:
    response = maria.post(f"/api/intents/{story.maria_intent}/deliver")
    assert [response.status_code, response.json()["status"]] == [200, "delivered"]
    assert response.json()["delivered_at"] is not None
    expected = "Maria marcou como entregue a doação para a necessidade Ração."
    assert said(ana) == ["intent_delivered", expected]


@pytest.mark.parametrize(("need", "status", "detail"), NEEDS)
def test_a_repeated_interest_or_a_closed_need_is_refused(
    maria: Client, story: Story, need: str, status: int, detail: str
) -> None:
    response = maria.post(f"/api/needs/{getattr(story, need)}/intents")
    assert [response.status_code, response.json()] == [status, {"detail": detail}]


def test_the_manager_confirms_the_receipt_and_the_need_stays_open(
    ana: Client, maria: Client, story: Story
) -> None:
    response = ana.post(f"/api/intents/{story.maria_intent}/receive")
    assert [response.status_code, response.json()["status"]] == [200, "received"]
    assert response.json()["received_at"] is not None
    assert said(maria) == ["intent_status_changed", CHANGED.format("Recebida")]
    needs = ana.get("/api/institutions/1/needs").json()
    listed = [[need["title"], need["status"]] for need in needs]
    assert listed == [["Ração", "open"], ["Coleiras", "closed"]]
