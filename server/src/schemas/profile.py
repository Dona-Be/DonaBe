from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from src.domain.enums import Cause, Role
from src.schemas.text import StrictText

MAX_NAME_LENGTH = 100

# The size limit runs before the repeats are dropped
UniqueCauses = Annotated[
    list[Cause],
    Field(max_length=len(Cause)),
    AfterValidator(lambda causes: list(dict.fromkeys(causes))),
]


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str
    name: str
    picture_url: str | None
    phone: str | None = None
    role: Role | None = None
    postal_code: str | None = None
    preferred_causes: list[Cause] | None = None


class NewManager(BaseModel):
    phone: str


class NewDonor(BaseModel):
    phone: str
    postal_code: str
    preferred_causes: UniqueCauses


class ProfileChanges(StrictText):
    name: str | None = Field(default=None, pattern=r"\S", max_length=MAX_NAME_LENGTH)
    phone: str | None = None
    postal_code: str | None = None
    preferred_causes: UniqueCauses | None = None
