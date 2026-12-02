# an external failure forged log lines, a 422 echoed the body or gave 500
import json

import pytest
from starlette.requests import Request

from src.api.error_handlers import respond_with_error
from src.connectors.exceptions import ExternalServiceError
from tests.support.world import World, reason

DOWN = "Um serviço externo não respondeu. Tente novamente em alguns minutos."
REQUEST = Request(
    {"type": "http", "method": "GET", "path": "/", "headers": [], "query_string": b""}
)


def test_external_failure_log_stays_on_one_short_line(caplog: pytest.LogCaptureFixture) -> None:
    error = ExternalServiceError("CNPJá answered\nINFO: fake line")
    error.__cause__ = ValueError("y" * 1000)

    response = respond_with_error(REQUEST, error)

    assert response.status_code == 503
    assert response.headers["retry-after"] == "60"
    assert json.loads(bytes(response.body)) == {"detail": DOWN}
    assert "'CNPJá answered\\nINFO: fake line'" in caplog.text
    assert "\nINFO: fake line" not in caplog.text
    assert "y" * 200 in caplog.text
    assert "y" * 201 not in caplog.text
    assert DOWN not in caplog.text


@pytest.mark.parametrize(
    ("body", "expected"),
    [(b'{"name": "\\ud800"}', "string_unicode"), (b'{"name": NaN}', "string_type")],
    ids=["lone surrogate", "NaN"],
)
def test_a_body_that_cannot_be_echoed_is_still_unprocessable(
    world: World, body: bytes, expected: str
) -> None:
    maria = world.donor("Maria")
    headers = {"content-type": "application/json"}

    response = maria.patch("/api/profiles/me", content=body, headers=headers)

    assert [response.status_code, reason(response)] == [422, [expected, ["body", "name"]]]


def test_a_refused_password_is_not_sent_back(world: World) -> None:
    body = {"name": "Lucas", "email": "lucas@example.com", "password": "segredo"}

    response = world.visitor().post("/api/auth/register", json=body)

    assert response.status_code == 422
    assert "segredo" not in response.text
    assert [set(item) for item in response.json()["detail"]] == [{"type", "loc", "msg"}]
