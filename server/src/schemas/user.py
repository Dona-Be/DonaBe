from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from src.domain.enums import Role
from src.schemas.institution import EMAIL_FORMAT, MAX_TEXT_LENGTH
from src.schemas.profile import MAX_NAME_LENGTH
from src.schemas.text import StrictText

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128

AccountEmail = Annotated[
    str, Field(pattern=EMAIL_FORMAT, max_length=MAX_TEXT_LENGTH), AfterValidator(str.lower)
]


class PublicUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    picture_url: str | None
    role: Role


class Credentials(StrictText):
    email: AccountEmail
    password: str = Field(max_length=MAX_PASSWORD_LENGTH)


class NewAccount(Credentials):
    name: str = Field(pattern=r"\S", max_length=MAX_NAME_LENGTH)
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)
