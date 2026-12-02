import logging

from src.connectors.addresses import AddressLookup
from src.connectors.exceptions import ExternalServiceError
from src.connectors.schemas import Address
from src.core.logs import describe_cause, one_line
from src.domain.exceptions import CepNotFoundError

logger = logging.getLogger(__name__)


class FallbackAddressLookup(AddressLookup):
    def __init__(self, primary: AddressLookup, fallback: AddressLookup) -> None:
        self._primary = primary
        self._fallback = fallback

    def get_address(self, cep: str) -> Address:
        try:
            address = self._primary.get_address(cep)
        except (ExternalServiceError, CepNotFoundError) as error:
            return self._ask_fallback(cep, error)
        if address.coordinates is None:
            return self._ask_fallback(cep, None)
        return address

    def _ask_fallback(self, cep: str, error: Exception | None) -> Address:
        logger.warning("Asking the fallback address lookup: %s", fallback_reason(error))
        return self._fallback.get_address(cep)


def fallback_reason(error: Exception | None) -> str:
    if error is None:
        return "the address has no coordinates"
    if not isinstance(error, ExternalServiceError):
        return describe_cause(error)
    if error.__cause__ is None:
        return one_line(error.log_message)
    return f"{one_line(error.log_message)}: {describe_cause(error)}"
