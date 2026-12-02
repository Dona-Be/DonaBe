from typing import Any

from fastapi.testclient import TestClient

SEARCH = "/api/institutions/search"


def found(donor: TestClient, **params: Any) -> dict[str, Any]:
    response = donor.get(SEARCH, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def names(page: dict[str, Any]) -> list[str]:
    return [item["legal_name"] for item in page["results"]]
