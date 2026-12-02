import pytest

from src.connectors.address_fallback import FallbackAddressLookup
from src.connectors.exceptions import ExternalServiceError, RateLimitedError
from src.connectors.schemas import Address, Coordinates
from src.domain.exceptions import CepNotFoundError, InvalidCepError
from tests.fakes import FakeAddressLookup

PAULISTA = Address(
    postal_code="01310200",
    state="SP",
    city="São Paulo",
    neighborhood="Bela Vista",
    street="Avenida Paulista",
    coordinates=Coordinates(latitude=-23.5632188, longitude=-46.6542596),
)
CITY_CENTER = PAULISTA.model_copy(
    update={"coordinates": Coordinates(latitude=-23.5475, longitude=-46.63611)}
)
WITHOUT_COORDINATES = PAULISTA.model_copy(update={"coordinates": None})


def test_the_primary_answer_with_coordinates_is_final() -> None:
    fallback = FakeAddressLookup(CITY_CENTER)
    lookup = FallbackAddressLookup(FakeAddressLookup(PAULISTA), fallback)

    assert lookup.get_address("01310200") == PAULISTA
    assert fallback.calls == []


@pytest.mark.parametrize(
    "answer",
    [
        ExternalServiceError("AwesomeAPI answered HTTP 500"),
        RateLimitedError("AwesomeAPI rate limit reached"),
        CepNotFoundError("01310200"),
        WITHOUT_COORDINATES,
    ],
    ids=["down", "rate limited", "not found", "without coordinates"],
)
def test_the_fallback_answers_when_the_primary_cannot(answer: Address | Exception) -> None:
    fallback = FakeAddressLookup(CITY_CENTER)
    lookup = FallbackAddressLookup(FakeAddressLookup(answer), fallback)

    assert lookup.get_address("01310200") == CITY_CENTER
    assert fallback.calls == ["01310200"]


def test_an_invalid_cep_does_not_reach_the_fallback() -> None:
    fallback = FakeAddressLookup(CITY_CENTER)
    lookup = FallbackAddressLookup(FakeAddressLookup(InvalidCepError()), fallback)

    with pytest.raises(InvalidCepError):
        lookup.get_address("01310200")

    assert fallback.calls == []


def test_the_fallback_error_is_final() -> None:
    primary = FakeAddressLookup(ExternalServiceError("AwesomeAPI request failed"))
    lookup = FallbackAddressLookup(primary, FakeAddressLookup(CepNotFoundError("01310200")))

    with pytest.raises(CepNotFoundError):
        lookup.get_address("01310200")


def test_each_fallback_leaves_one_short_warning(caplog: pytest.LogCaptureFixture) -> None:
    error = ExternalServiceError("AwesomeAPI answered\nINFO: fake line")
    error.__cause__ = ValueError("y" * 1000)
    lookup = FallbackAddressLookup(FakeAddressLookup(error), FakeAddressLookup(PAULISTA))

    assert lookup.get_address("01310200") == PAULISTA
    assert len(caplog.records) == 1
    assert "'AwesomeAPI answered\\nINFO: fake line'" in caplog.text
    assert "\nINFO: fake line" not in caplog.text
    assert "y" * 200 in caplog.text
    assert "y" * 201 not in caplog.text
