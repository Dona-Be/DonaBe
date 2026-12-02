from typing import Any

import httpx2

from src.connectors.addresses import AddressLookup, coordinates_or_none, raise_for_status
from src.connectors.exceptions import ExternalServiceError
from src.connectors.json_api import get_bytes, parse_json
from src.connectors.schemas import MALFORMED_BODY_ERRORS, Address
from src.domain.cep import CEP_DIGITS
from src.domain.exceptions import InvalidCepError

AWESOMEAPI_URL = "https://cep.awesomeapi.com.br"
SERVICE_NAME = "AwesomeAPI"


class AwesomeApiAddressLookup(AddressLookup):
    def __init__(self, client: httpx2.Client, base_url: str = AWESOMEAPI_URL) -> None:
        self._client = client
        self._base_url = base_url

    def get_address(self, cep: str) -> Address:
        if not CEP_DIGITS.fullmatch(cep):
            raise InvalidCepError()
        url = f"{self._base_url}/json/{cep}"
        status_code, body = get_bytes(self._client, url, SERVICE_NAME)
        raise_for_status(status_code, cep, SERVICE_NAME)
        try:
            return address_from(parse_json(body, SERVICE_NAME))
        except MALFORMED_BODY_ERRORS as error:
            raise ExternalServiceError(f"{SERVICE_NAME} sent an unexpected body") from error


def address_from(data: dict[str, Any]) -> Address:
    return Address(
        postal_code=data["cep"],
        state=data["state"],
        city=data["city"],
        neighborhood=data.get("district") or None,
        street=data.get("address") or None,
        coordinates=coordinates_or_none(data.get("lat"), data.get("lng")),
    )
