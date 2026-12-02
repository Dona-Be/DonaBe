import pytest
from fastapi.testclient import TestClient

UNKNOWN_PATH = (404, "Recurso não encontrado.", None)
WRONG_METHOD = (405, "Método não permitido.", "GET")


@pytest.mark.parametrize(
    ("method", "path", "expected"),
    [("GET", "/api/nao-existe", UNKNOWN_PATH), ("DELETE", "/api/health", WRONG_METHOD)],
)
def test_unknown_path_or_method_answers_in_portuguese(
    client: TestClient, method: str, path: str, expected: tuple[int, str, str | None]
) -> None:
    status_code, detail, allow = expected

    response = client.request(method, path)

    assert response.status_code == status_code
    assert response.json() == {"detail": detail}
    assert response.headers.get("allow") == allow
