from datetime import datetime
from types import SimpleNamespace as Story
from typing import Any

import pytest
from fastapi.testclient import TestClient as Client

from tests.support.dates import tomorrow_at_10_brt
from tests.support.world import World, reason

AMIGOS, NOTES = "20000001000143", "/api/notifications"
MARIA_WANTS = "Maria quer doar para a necessidade Ração."
JOANA_CANCELLED = "Joana cancelou a doação para a necessidade Ração."


def listed(client: Client, **params: Any) -> list[dict[str, Any]]:
    response = client.get(NOTES, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def count_of(client: Client) -> dict[str, int]:
    return client.get(f"{NOTES}/unread-count").json()


def read_at(client: Client, note_id: int) -> str | None:
    return next(note["read_at"] for note in listed(client) if note["id"] == note_id)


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


def test_each_user_lists_only_their_notifications_newest_first(
    ana: Client, maria: Client, story: Story
) -> None:
    story.intent = maria.post(f"/api/needs/{story.racao}/intents").json()["id"]
    assert ana.post(f"/api/intents/{story.intent}/contact").status_code == 200
    when = {"scheduled_for": tomorrow_at_10_brt().isoformat()}
    assert ana.post(f"/api/intents/{story.intent}/schedule", json=when).status_code == 200
    mine, hers = listed(maria), listed(ana)
    story.scheduled, story.contacted = (note["id"] for note in mine)
    story.hers = hers[0]["id"]
    stamps = [datetime.fromisoformat(note["created_at"]) for note in mine]
    assert [[note["type"], note["read_at"], note["donation_intent_id"]] for note in mine] == [
        ["intent_status_changed", None, story.intent]
    ] * 2
    assert stamps == sorted(stamps, reverse=True)
    assert [[note["type"], note["message"]] for note in hers] == [
        ["intent_registered", MARIA_WANTS]
    ]


def test_reading_one_keeps_its_first_read_date(maria: Client, story: Story) -> None:
    first = maria.post(f"{NOTES}/{story.contacted}/read")
    story.first_read = read_at(maria, story.contacted)
    second = maria.post(f"{NOTES}/{story.contacted}/read")
    assert [first.status_code, second.status_code] == [204, 204]
    assert story.first_read is not None
    assert read_at(maria, story.contacted) == story.first_read
    assert read_at(maria, story.scheduled) is None


def test_unread_filter_and_count_follow_the_reads(maria: Client, story: Story) -> None:
    unread = [note["id"] for note in listed(maria, unread=True)]
    every = [note["id"] for note in listed(maria, unread=False)]
    assert [unread, every] == [[story.scheduled], [story.scheduled, story.contacted]]
    assert count_of(maria) == {"count": 1}


def test_someone_elses_notification_is_not_found(maria: Client, ana: Client, story: Story) -> None:
    response = maria.post(f"{NOTES}/{story.hers}/read")
    assert [response.status_code, response.json()] == [
        404,
        {"detail": "Notificação não encontrada."},
    ]
    assert count_of(ana) == {"count": 1}


def test_read_all_marks_only_your_own(ana: Client, maria: Client, story: Story) -> None:
    response = maria.post(f"{NOTES}/read-all")
    assert response.status_code == 204
    assert [count_of(maria), count_of(ana)] == [{"count": 0}, {"count": 1}]
    assert read_at(maria, story.contacted) == story.first_read


def test_each_page_has_20_notifications(
    world: World, ana: Client, joana: Client, story: Story
) -> None:
    world.register_and_cancel(joana, story.racao, 9)
    last = joana.post(f"/api/needs/{story.racao}/intents")
    assert last.status_code == 201
    full = [listed(ana, page=number) for number in (1, 2)]
    assert [len(full[0]), full[1]] == [20, []]
    assert joana.post(f"/api/intents/{last.json()['id']}/cancel").status_code == 200
    first, second = (listed(ana, page=number) for number in (1, 2))
    assert [first[0]["message"], [note["message"] for note in second]] == [
        JOANA_CANCELLED,
        [MARIA_WANTS],
    ]


def test_a_page_out_of_range_is_refused(ana: Client) -> None:
    response = ana.get(NOTES, params={"page": 2147483648})
    assert [response.status_code, reason(response)] == [422, ["less_than_equal", ["query", "page"]]]


def test_the_manager_cannot_read_a_donor_notification(ana: Client, story: Story) -> None:
    response = ana.post(f"{NOTES}/{story.scheduled}/read")
    assert response.status_code == 404
    assert response.json() == {"detail": "Notificação não encontrada."}
