# an external failure forged log lines, an unechoable body gave 500
import json

import pytest
from starlette.requests import Request

from src.api.error_handlers import respond_with_error
from src.connectors.exceptions import ExternalServiceError
from tests.support.world import World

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
    "body", [b'{"name": "\\ud800"}', b'{"name": NaN}'], ids=["lone surrogate", "NaN"]
)
def test_a_body_that_cannot_be_echoed_is_still_unprocessable(world: World, body: bytes) -> None:
    maria = world.donor("Maria")
    headers = {"content-type": "application/json"}

    response = maria.patch("/api/profiles/me", content=body, headers=headers)

    assert response.status_code == 422
    assert response.json() == {"detail": "Os dados enviados contêm valores inválidos."}
