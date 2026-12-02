# hostile or slow external answers took the API down or forged log lines
import gzip
import time
from collections.abc import Callable, Iterator
from typing import Any

import httpx2
import pytest

from src.connectors.address_fallback import FallbackAddressLookup
from src.connectors.addresses import AddressLookup, BrasilApiAddressLookup
from src.connectors.awesomeapi import AwesomeApiAddressLookup
from src.connectors.exceptions import ExternalServiceError
from src.connectors.json_api import get_bytes, parse_json
from src.connectors.schemas import Address, Coordinates
from tests.support import places
from tests.support.fakes import FakeApi, FakeClock

URL = "https://api.exemplo/recurso"
SERVICE = "Exemplo"
CEP = "01310200"
PAULISTA = Address(
    postal_code=CEP,
    state="SP",
    city="São Paulo",
    neighborhood="Bela Vista",
    street="Avenida Paulista",
    coordinates=Coordinates(latitude=-23.5632188, longitude=-46.6542596),
)


class Answers(AddressLookup):
    def __init__(self, answer: Address | Exception) -> None:
        self._answer = answer

    def get_address(self, cep: str) -> Address:
        if isinstance(self._answer, Exception):
            raise self._answer
        return self._answer


def outcome(call: Callable[[], Any]) -> Any:
    # what a call gives, or the log line of the external failure it raised
    try:
        return call()
    except ExternalServiceError as error:
        return error.log_message


def body_length(client: httpx2.Client) -> Any:
    return outcome(lambda: len(get_bytes(client, URL, SERVICE)[1]))


def test_get_bytes_never_follows_a_redirect(fake_api: FakeApi) -> None:
    fake_api.response = httpx2.Response(302, headers={"Location": "http://10.0.0.1/"})

    status_code, _ = get_bytes(fake_api.client(follow_redirects=True), URL, SERVICE)

    assert status_code == 302
    assert len(fake_api.requests) == 1


@pytest.mark.parametrize(
    ("content", "headers", "expected"),
    [
        (iter([b"x" * 500_000, b"x" * 500_000]), {}, 1_000_000),
        (
            iter([gzip.compress(b"x" * 1_000_001)]),
            {"Content-Encoding": "gzip"},
            "Exemplo sent a body over 1000000 bytes",
        ),
    ],
    ids=["two chunks at the limit", "gzip over the limit"],
)
def test_get_bytes_stops_at_one_megabyte(
    content: Iterator[bytes], headers: dict[str, str], expected: object, fake_api: FakeApi
) -> None:
    fake_api.response = httpx2.Response(200, content=content, headers=headers)

    assert body_length(fake_api.client()) == expected


def test_get_bytes_sets_its_timeout_and_a_deadline_for_the_whole_body(
    fake_api: FakeApi, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = FakeClock()
    monkeypatch.setattr(time, "monotonic", clock.monotonic)
    sent: list[bytes] = []

    def body() -> Iterator[bytes]:
        for _ in range(20):
            sent.append(b" ")
            yield b" "

    fake_api.response = httpx2.Response(200, content=body())

    assert body_length(fake_api.client()) == "Exemplo took longer than the deadline"
    assert len(sent) == 6
    assert fake_api.requests[0].extensions["timeout"] == httpx2.Timeout(5.0).as_dict()


@pytest.mark.parametrize(
    "body", [b"[" * 100_000 + b"]" * 100_000, b'{"a": NaN}'], ids=["deep nesting", "NaN"]
)
def test_parse_json_refuses_deep_nesting_and_nan(body: bytes) -> None:
    assert outcome(lambda: parse_json(body, SERVICE)) == "Exemplo sent invalid JSON"


def test_brasilapi_refuses_a_boolean_coordinate(fake_api: FakeApi) -> None:
    body = places.brasil_body(CEP, places.PAULISTA)
    body["location"]["coordinates"]["latitude"] = True
    fake_api.response = httpx2.Response(200, json=body)
    lookup = BrasilApiAddressLookup(fake_api.client())

    assert outcome(lambda: lookup.get_address(CEP)) == "BrasilAPI sent an unexpected body"


@pytest.mark.parametrize(
    ("coordinates", "expected"),
    [
        ({"lat": "-23.5632188", "lng": "-46.6542596"}, PAULISTA),
        ({"lat": "", "lng": ""}, PAULISTA.model_copy(update={"coordinates": None})),
        ({"lat": "NaN"}, "AwesomeAPI sent an unexpected body"),
        ({"lat": True}, "AwesomeAPI sent an unexpected body"),
    ],
    ids=["text", "empty", "NaN", "boolean"],
)
def test_awesomeapi_reads_text_coordinates_and_refuses_odd_ones(
    coordinates: dict[str, object], expected: object, fake_api: FakeApi
) -> None:
    body = {**places.awesome_body(CEP, places.PAULISTA), **coordinates}
    fake_api.response = httpx2.Response(200, json=body)
    lookup = AwesomeApiAddressLookup(fake_api.client())

    assert outcome(lambda: lookup.get_address(CEP)) == expected


def test_the_fallback_warns_on_one_short_line(caplog: pytest.LogCaptureFixture) -> None:
    error = ExternalServiceError("AwesomeAPI answered\nINFO: fake line")
    error.__cause__ = ValueError("y" * 1000)
    lookup = FallbackAddressLookup(Answers(error), Answers(PAULISTA))

    assert lookup.get_address(CEP) == PAULISTA
    assert len(caplog.records) == 1
    assert "'AwesomeAPI answered\\nINFO: fake line'" in caplog.text
    assert "\nINFO: fake line" not in caplog.text
    assert "y" * 200 in caplog.text
    assert "y" * 201 not in caplog.text
