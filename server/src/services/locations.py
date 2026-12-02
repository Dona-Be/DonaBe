from geoalchemy2 import WKTElement

from src.connectors.addresses import AddressLookup
from src.connectors.schemas import Address
from src.domain.cep import normalize_cep
from src.domain.exceptions import CepWithoutCoordinatesError
from src.models.institution import WGS84_SRID


class LocationService:
    def __init__(self, addresses: AddressLookup) -> None:
        self._addresses = addresses

    def locate(self, cep: str) -> Address:
        digits = normalize_cep(cep)
        address = self._addresses.get_address(digits)
        if address.coordinates is None:
            raise CepWithoutCoordinatesError(digits)
        return address

    def point_of(self, cep: str) -> WKTElement:
        coordinates = self.locate(cep).coordinates
        return WKTElement(f"POINT({coordinates.longitude} {coordinates.latitude})", srid=WGS84_SRID)
