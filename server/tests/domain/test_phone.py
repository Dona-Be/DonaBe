import pytest

from src.domain.exceptions import InvalidPhoneError
from src.domain.phone import validate_cellphone_or_landline
from tests.helpers import fullwidth


@pytest.mark.parametrize(
    ("number", "digits"),
    [
        ("(11) 99999-0000", "11999990000"),
        ("11999990000", "11999990000"),
        ("(11) 2000-0000", "1120000000"),
        ("1120000000", "1120000000"),
    ],
    ids=["formatted cellphone", "cellphone digits", "formatted landline", "landline digits"],
)
def test_validate_cellphone_or_landline_keeps_only_the_digits(number: str, digits: str) -> None:
    assert validate_cellphone_or_landline(number) == digits


@pytest.mark.parametrize(
    "number",
    [
        "(11) 2000-000",
        "(11) 99999-00000",
        "(11) 9000-0000",
        "(11) 6000-0000",
        fullwidth("11999990000"),
        "(25) 99999-0000",
    ],
    ids=[
        "too short",
        "too long",
        "ten digits starting with 9",
        "landline starting with 6",
        "non ascii digits",
        "unknown area code",
    ],
)
def test_validate_cellphone_or_landline_rejects_invalid_numbers(number: str) -> None:
    with pytest.raises(InvalidPhoneError):
        validate_cellphone_or_landline(number)
