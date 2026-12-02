import pytest

from src.connectors.schemas import Address, Coordinates
from src.domain.exceptions import CepNotFoundError, CepWithoutCoordinatesError, InvalidCepError
from src.models.institution import WGS84_SRID
from src.services.locations import LocationService
from tests.fakes import FakeAddressLookup

PRACA_DA_SE = Coordinates(latitude=-23.5503898, longitude=-46.633081)
SE_ADDRESS = Address(postal_code="01001000", state="SP", city="São Paulo", coordinates=PRACA_DA_SE)


def service_with(answer: Address | Exception) -> tuple[LocationService, FakeAddressLookup]:
    addresses = FakeAddressLookup(answer)
    return LocationService(addresses), addresses


def test_locate_normalizes_the_cep_and_returns_the_address() -> None:
    service, addresses = service_with(SE_ADDRESS)

    assert service.locate("01001-000") == SE_ADDRESS
    assert addresses.calls == ["01001000"]


def test_locate_rejects_an_address_without_coordinates() -> None:
    service, _ = service_with(Address(postal_code="69945000", state="AC", city="Acrelândia"))

    with pytest.raises(CepWithoutCoordinatesError, match="69945000"):
        service.locate("69945-000")


def test_locate_rejects_an_invalid_cep_without_calling_the_lookup() -> None:
    service, addresses = service_with(SE_ADDRESS)

    with pytest.raises(InvalidCepError):
        service.locate("0100100")

    assert addresses.calls == []


def test_locate_propagates_a_cep_that_was_not_found() -> None:
    service, _ = service_with(CepNotFoundError("01001000"))

    with pytest.raises(CepNotFoundError):
        service.locate("01001000")


def test_point_of_is_the_geography_point_of_the_cep() -> None:
    service, _ = service_with(SE_ADDRESS)

    point = service.point_of("01001-000")

    assert (point.desc, point.srid) == ("POINT(-46.633081 -23.5503898)", WGS84_SRID)
