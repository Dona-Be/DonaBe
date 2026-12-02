from typing import Any

import httpx2
from fastapi.testclient import TestClient
from sqlalchemy import select

from src.models.donation_intent import DonationIntent
from tests.support.world import World

INVALID = "Não é possível fazer essa mudança de status na intenção de doação."


def said(client: TestClient) -> list[str]:
    # the newest notification of the user, as its type and text
    note = client.get("/api/notifications").json()[0]
    return [note["type"], note["message"]]


def status_of(world: World, intent_id: int) -> str:
    return world.scalar(select(DonationIntent.status).where(DonationIntent.id == intent_id))


def refusal(response: httpx2.Response) -> list[Any]:
    # status and detail, or each error as its type and message
    detail = response.json()["detail"]
    shown = detail if isinstance(detail, str) else [[e["type"], e["msg"]] for e in detail]
    return [response.status_code, shown]
