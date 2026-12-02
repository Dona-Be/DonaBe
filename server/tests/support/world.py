from collections.abc import Iterable, Iterator, Sequence
from contextlib import ExitStack, contextmanager
from typing import Any

import httpx2
from fastapi.testclient import TestClient
from sqlalchemy import text

from src.api.dependencies import get_google_client, get_http_client
from src.api.frontend_paths import LOGIN_PATH
from src.api.rate_limits import ALL_LIMITERS
from src.auth.google import GoogleClient
from src.core.config import settings
from src.core.database import engine
from src.main import app
from src.models import Base
from tests.support import companies, places
from tests.support.contacts import PHONE, registration
from tests.support.external import FakeExternalApis
from tests.support.google import FakeGoogle
from tests.support.reads import Reads

CALLBACK = "/api/auth/callback/google"


def email_of(name: str) -> str:
    return f"{name.lower()}@exemplo.com"


def signup(
    cep: str, causes: Sequence[str] = ("animals", "health"), phone: str = PHONE
) -> dict[str, object]:
    return {"postal_code": cep, "preferred_causes": list(causes), "phone": phone}


def reason(response: httpx2.Response) -> object:
    # a route refusal gives its message, a Pydantic one its type and loc
    detail = response.json()["detail"]
    return detail if isinstance(detail, str) else [detail[0]["type"], detail[0]["loc"]]


def cookies_set_by(response: httpx2.Response) -> dict[str, str]:
    return {header.split("=", 1)[0]: header for header in response.headers.get_list("set-cookie")}


class World(Reads):
    def __init__(self, stack: ExitStack) -> None:
        self.google = FakeGoogle()
        self.apis = FakeExternalApis(places.AWESOMEAPI, places.BRASILAPI, companies.CNPJA)
        self._stack = stack

    def visitor(self) -> TestClient:
        client = TestClient(app, follow_redirects=False)
        self._stack.callback(client.close)
        return client

    def login(
        self, name: str, *, email: str | None = None, client: TestClient | None = None
    ) -> TestClient:
        return self._callback(name, email, client)[0]

    def pending(self, name: str, *, email: str | None = None) -> TestClient:
        client, response = self._callback(name, email, None)
        assert response.headers["location"] == settings.frontend_page(LOGIN_PATH)
        return client

    def donor(
        self,
        name: str,
        cep: str = "01310-200",
        causes: Sequence[str] = ("animals", "health"),
        phone: str = PHONE,
        *,
        email: str | None = None,
    ) -> TestClient:
        client = self.pending(name, email=email)
        response = client.post("/api/profiles/donor", json=signup(cep, causes, phone))
        assert response.status_code == 201, response.text
        return client

    def manager(self, name: str, *, email: str | None = None) -> TestClient:
        client = self.pending(name, email=email)
        response = client.post("/api/profiles/manager", json={"phone": PHONE})
        assert response.status_code == 201, response.text
        return client

    def institution(self, manager: TestClient, cnpj: str, **details: Any) -> dict[str, Any]:
        response = manager.post("/api/institutions", json=registration(cnpj, **details))
        assert response.status_code == 201, response.text
        return response.json()

    def need(
        self,
        manager: TestClient,
        institution_id: int,
        title: str,
        description: str = "Doação",
        **fields: Any,
    ) -> dict[str, Any]:
        body = {"title": title, "description": description, **fields}
        response = manager.post(f"/api/institutions/{institution_id}/needs", json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def register_many(self, manager: TestClient, cnpjs: Iterable[str]) -> None:
        for cnpj in cnpjs:
            self.institution(manager, cnpj)

    def register_and_cancel(self, donor: TestClient, need_id: int, times: int) -> None:
        for _ in range(times):
            intent = donor.post(f"/api/needs/{need_id}/intents")
            assert intent.status_code == 201, intent.text
            cancelled = donor.post(f"/api/intents/{intent.json()['id']}/cancel")
            assert cancelled.status_code == 200, cancelled.text

    def _callback(
        self, name: str, email: str | None, client: TestClient | None
    ) -> tuple[TestClient, httpx2.Response]:
        if client is None:
            client = self.visitor()
        self.google.answer_next(email or email_of(name), name)
        response = client.get(CALLBACK)
        assert response.status_code == 307, response.text
        return client, response


def empty_world() -> None:
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    for limiter in ALL_LIMITERS:
        limiter.reset()


@contextmanager
def open_world() -> Iterator[World]:
    empty_world()
    try:
        with ExitStack() as stack:
            world = World(stack)
            http = stack.enter_context(world.apis.client())
            app.dependency_overrides[get_google_client] = lambda: GoogleClient(world.google)
            app.dependency_overrides[get_http_client] = lambda: http
            yield world
    finally:
        app.dependency_overrides.clear()
        # also on exit, so whatever runs next on this database starts empty
        empty_world()
