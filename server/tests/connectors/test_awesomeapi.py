from typing import Any

import httpx2
import pytest

from src.connectors.awesomeapi import AwesomeApiAddressLookup
from src.connectors.exceptions import ExternalServiceError, RateLimitedError
from src.connectors.schemas import Address, Coordinates
from src.domain.exceptions import CepNotFoundError, InvalidCepError
from tests.connectors.fakes import FakeApi
from tests.connectors.samples import AWESOME_PAULISTA

NOT_FOUND = {"code": "not_found", "message": "O CEP 01310200 nao foi encontrado"}
INVALID = {"code": "invalid", "message": "CEP invalido, tente: 00000000"}
WITHOUT_COORDINATES = {
    key: value for key, value in AWESOME_PAULISTA.items() if key not in ("lat", "lng")
}
WITHOUT_STATE = {key: value for key, value in AWESOME_PAULISTA.items() if key != "state"}


@pytest.fixture
def lookup(fake_api: FakeApi) -> AwesomeApiAddressLookup:
    return AwesomeApiAddressLookup(fake_api.client())


def test_get_address_reads_the_awesomeapi_answer(
    fake_api: FakeApi, lookup: AwesomeApiAddressLookup
) -> None:
    fake_api.response = httpx2.Response(200, json=AWESOME_PAULISTA)

    address = lookup.get_address("01310200")

    assert address == Address(
        postal_code="01310200",
        state="SP",
        city="São Paulo",
        neighborhood="Bela Vista",
        street="Avenida Paulista",
        coordinates=Coordinates(latitude=-23.5632188, longitude=-46.6542596),
    )
    assert str(fake_api.requests[0].url) == "https://cep.awesomeapi.com.br/json/01310200"


@pytest.mark.parametrize(
    ("response", "error", "log_message"),
    [
        (httpx2.Response(400, json=INVALID), InvalidCepError, None),
        (httpx2.Response(404, json=NOT_FOUND), CepNotFoundError, None),
        (httpx2.Response(429), RateLimitedError, "AwesomeAPI rate limit reached"),
        (httpx2.Response(500), ExternalServiceError, "AwesomeAPI answered HTTP 500"),
    ],
    ids=["400", "404", "429", "500"],
)
def test_get_address_maps_each_status_to_an_error(
    response: httpx2.Response,
    error: type[Exception],
    log_message: str | None,
    fake_api: FakeApi,
    lookup: AwesomeApiAddressLookup,
) -> None:
    fake_api.response = response

    with pytest.raises(error) as caught:
        lookup.get_address("01310200")

    assert getattr(caught.value, "log_message", None) == log_message


@pytest.mark.parametrize(
    "body",
    [{**AWESOME_PAULISTA, "lat": "", "lng": ""}, WITHOUT_COORDINATES],
    ids=["empty", "missing"],
)
def test_get_address_without_coordinates_has_none(
    body: dict[str, Any], fake_api: FakeApi, lookup: AwesomeApiAddressLookup
) -> None:
    fake_api.response = httpx2.Response(200, json=body)

    address = lookup.get_address("01310200")

    assert address.city == "São Paulo"
    assert address.coordinates is None


@pytest.mark.parametrize(
    "body",
    [
        {**AWESOME_PAULISTA, "lat": "NaN"},
        {**AWESOME_PAULISTA, "lat": True},
        WITHOUT_STATE,
        {**AWESOME_PAULISTA, "lat": "-91"},
    ],
    ids=["nan", "boolean", "without state", "out of range"],
)
def test_get_address_refuses_an_unexpected_body(
    body: dict[str, Any], fake_api: FakeApi, lookup: AwesomeApiAddressLookup
) -> None:
    fake_api.response = httpx2.Response(200, json=body)

    with pytest.raises(ExternalServiceError) as caught:
        lookup.get_address("01310200")

    assert caught.value.log_message == "AwesomeAPI sent an unexpected body"


def test_get_address_reports_a_network_failure() -> None:
    offline = AwesomeApiAddressLookup(FakeApi(httpx2.ReadTimeout("slow")).client())

    with pytest.raises(ExternalServiceError):
        offline.get_address("01310200")


def test_get_address_refuses_a_cep_that_is_not_8_digits(
    fake_api: FakeApi, lookup: AwesomeApiAddressLookup
) -> None:
    with pytest.raises(InvalidCepError):
        lookup.get_address("0131020")

    assert fake_api.requests == []
