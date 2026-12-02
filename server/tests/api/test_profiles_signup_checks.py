import httpx2
import pytest
from fastapi.testclient import TestClient

from src.domain.enums import Cause
from tests.api.helpers import DONOR_SIGNUP, GOOGLE_CALLBACK, PENDING_SIGNUP_COOKIE, sign_up
from tests.connectors.fakes import FakeApi
from tests.connectors.samples import PAULISTA
from tests.fakes import USER_EMAIL


@pytest.mark.parametrize(
    ("phone", "cep_answer"),
    [
        # BrasilAPI would time out, but the phone is refused first
        ("(25) 99999-0000", httpx2.ReadTimeout("slow")),
        ("(11) 9999-000", httpx2.Response(200, json=PAULISTA)),
    ],
    ids=["unknown area code", "short number"],
)
def test_an_invalid_phone_is_refused_before_the_cep_lookup(
    client: TestClient,
    brasilapi: FakeApi,
    awesomeapi: FakeApi,
    phone: str,
    cep_answer: httpx2.Response | Exception,
) -> None:
    brasilapi.response = cep_answer

    response = sign_up(client, "donor", {**DONOR_SIGNUP, "phone": phone})

    assert response.status_code == 422
    assert response.json() == {"detail": "O telefone informado é inválido."}
    assert awesomeapi.requests == []
    assert brasilapi.requests == []


def test_a_second_device_is_refused_before_the_cep_lookup(
    client: TestClient, brasilapi: FakeApi, awesomeapi: FakeApi
) -> None:
    client.get(GOOGLE_CALLBACK, follow_redirects=False)
    pending_signup = client.cookies[PENDING_SIGNUP_COOKIE]
    assert client.post("/api/profiles/manager").status_code == 201
    # The second device only has the pending signup of the same Google account
    client.cookies.clear()
    client.cookies.set(PENDING_SIGNUP_COOKIE, pending_signup)

    response = client.post("/api/profiles/donor", json=DONOR_SIGNUP)

    assert response.status_code == 409
    assert response.json() == {
        "detail": f"Já existe um usuário cadastrado com o e-mail {USER_EMAIL}."
    }
    assert awesomeapi.requests == []
    assert brasilapi.requests == []


def test_repeated_causes_are_saved_once(client: TestClient, brasilapi: FakeApi) -> None:
    data = {**DONOR_SIGNUP, "preferred_causes": ["animals", "health", "animals"]}

    response = sign_up(client, "donor", data)

    assert response.status_code == 201
    assert response.json()["preferred_causes"] == ["animals", "health"]


def test_eleven_causes_are_refused_before_dropping_repeats(
    client: TestClient, brasilapi: FakeApi, awesomeapi: FakeApi
) -> None:
    causes = [*Cause, Cause.ANIMALS]

    response = sign_up(client, "donor", {**DONOR_SIGNUP, "preferred_causes": causes})

    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "too_long"
    assert awesomeapi.requests == []
    assert brasilapi.requests == []
