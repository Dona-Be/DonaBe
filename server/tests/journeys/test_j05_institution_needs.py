from datetime import datetime
from types import SimpleNamespace as Story

import pytest
from fastapi.testclient import TestClient as Client
from sqlalchemy import select

from src.models.need import Need
from tests.support.world import World

AMIGOS, NEEDS = "20000001000143", "/api/institutions/1/needs"
FIELDS = ["title", "description", "quantity"]
OWNER_ONLY = "Apenas o gestor da instituição pode alterar esta necessidade."
NOT_OPEN = "Apenas necessidades abertas podem mudar de status."
NOT_EDITABLE = "Apenas necessidades abertas podem ser editadas."
TOO_LONG = [["string_too_long", ["body", field]] for field in FIELDS]
LONG, FULL = ["x" * 201, "x" * 2001, "x" * 201], ["x" * 200, "x" * 2000, "x" * 200]
REFUSED, SAVED = [422, TOO_LONG, [None] * 3], [201, [], FULL]
LIMITS = [(LONG, REFUSED, 3), (FULL, SAVED, 4)]
SEEN = [
    ("ana", [["Ração", "fulfilled"], ["Coleiras", "closed"], ["Vacinas", "open"]]),
    ("visitor", [["Vacinas", "open"]]),
]


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def bruno(world: World) -> Client:
    return world.manager("Bruno")


@pytest.fixture(scope="module")
def visitor(world: World) -> Client:
    return world.visitor()


@pytest.fixture(scope="module", autouse=True)
def cast(world: World, ana: Client, bruno: Client, visitor: Client) -> None:
    world.institution(ana, AMIGOS)


@pytest.fixture(scope="module")
def later(world: World, ana: Client, story: Story) -> None:
    # the two needs B05-06 lists and the closing it checks
    story.coleiras = world.need(ana, 1, "Coleiras")["id"]
    world.need(ana, 1, "Vacinas")
    story.closing = ana.post(f"/api/needs/{story.coleiras}/close")


def stored(world: World, need_id: int) -> list[object]:
    # title and status as the database holds them
    columns = (Need.title, Need.status)
    return [world.scalar(select(column).where(Need.id == need_id)) for column in columns]


def test_the_manager_publishes_a_need(ana: Client, story: Story) -> None:
    body = {"title": "Ração", "description": "Ração para cães adultos", "quantity": "20 kg"}
    response = ana.post(NEEDS, json=body)
    story.racao = response.json()["id"]
    published = {"id": 1, **body, "status": "open", "closed_at": None}
    assert [response.status_code, response.json()] == [201, published]


def test_editing_keeps_null_fields_and_clears_an_empty_quantity(ana: Client, story: Story) -> None:
    changes = {"title": None, "description": "Ração para filhotes", "quantity": " "}
    response = ana.patch(f"/api/needs/{story.racao}", json=changes)
    edited = {"id": 1, "title": "Ração", "description": "Ração para filhotes", "quantity": None}
    assert [response.status_code, response.json()] == [
        200,
        {**edited, "status": "open", "closed_at": None},
    ]


def test_only_the_owner_changes_a_need(world: World, bruno: Client, story: Story) -> None:
    response = bruno.patch(f"/api/needs/{story.racao}", json={"title": "Outra"})
    assert [response.status_code, response.json()] == [403, {"detail": OWNER_ONLY}]
    assert stored(world, story.racao) == ["Ração", "open"]


def test_a_need_is_fulfilled_or_closed_only_once(ana: Client, story: Story) -> None:
    fulfilled = ana.post(f"/api/needs/{story.racao}/fulfill")
    closed = ana.post(f"/api/needs/{story.racao}/close")
    stamp = datetime.fromisoformat(fulfilled.json()["closed_at"])
    assert [fulfilled.status_code, fulfilled.json()["status"]] == [200, "fulfilled"]
    assert stamp.tzinfo is not None
    assert [closed.status_code, closed.json()] == [409, {"detail": NOT_OPEN}]


def test_a_need_no_longer_open_cannot_be_edited(world: World, ana: Client, story: Story) -> None:
    response = ana.patch(f"/api/needs/{story.racao}", json={"title": "Outra"})
    assert [response.status_code, response.json()] == [409, {"detail": NOT_EDITABLE}]
    assert stored(world, story.racao) == ["Ração", "fulfilled"]


@pytest.mark.usefixtures("later")
@pytest.mark.parametrize(("reader", "expected"), SEEN)
def test_only_the_owner_sees_needs_that_are_not_open(
    request: pytest.FixtureRequest, story: Story, reader: str, expected: list[list[str]]
) -> None:
    assert [story.closing.status_code, story.closing.json()["status"]] == [200, "closed"]
    response = request.getfixturevalue(reader).get(NEEDS)
    listed = [[need["title"], need["status"]] for need in response.json()]
    assert [response.status_code, listed] == [200, expected]


@pytest.mark.parametrize(("texts", "expected", "total"), LIMITS)
def test_need_texts_stop_at_their_limits(
    world: World, ana: Client, texts: list[str], expected: list[object], total: int
) -> None:
    response = ana.post(NEEDS, json=dict(zip(FIELDS, texts, strict=True)))
    answer = response.json()
    errors = [[item["type"], item["loc"]] for item in answer.get("detail", [])]
    echoed = [answer.get(field) for field in FIELDS]
    assert [response.status_code, errors, echoed] == expected
    assert world.count(Need) == total


def test_others_filtering_by_a_status_that_is_not_open_get_nothing(visitor: Client) -> None:
    response = visitor.get(NEEDS, params={"status": "fulfilled"})
    assert [response.status_code, response.json()] == [200, []]


def test_a_manager_cannot_publish_or_edit_in_another_institution(
    world: World, ana: Client, bruno: Client
) -> None:
    # Bruno signed up after Ana, so his ids are the greater ones
    world.institution(bruno, "60979457000111")
    fraldas = world.need(bruno, 2, "Fraldas")["id"]
    published = ana.post("/api/institutions/2/needs", json={"title": "Outra", "description": "-"})
    edited = ana.patch(f"/api/needs/{fraldas}", json={"title": "Outra"})
    answers = [[response.status_code, response.json()] for response in (published, edited)]
    assert answers == [[403, {"detail": OWNER_ONLY}]] * 2
    assert [stored(world, fraldas), world.count(Need)] == [["Fraldas", "open"], 5]
