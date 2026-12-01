from datetime import UTC, datetime

from pydantic import AliasPath, AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from src.domain.enums import DonationIntentStatus
from src.schemas.institution import MAX_DESCRIPTION_LENGTH
from src.schemas.text import StrictText

# psycopg cannot read a timestamp after the year 9999 back.
LATEST_DELIVERY = datetime(9999, 1, 1, tzinfo=UTC)


class NewIntent(StrictText):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str | None = Field(default=None, max_length=MAX_DESCRIPTION_LENGTH)

    @field_validator("message")
    @classmethod
    def blank_as_none(cls, message: str | None) -> str | None:
        return message or None


class ScheduleDelivery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scheduled_for: AwareDatetime = Field(lt=LATEST_DELIVERY)


class IntentInstitution(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    legal_name: str
    trade_name: str | None


class PublicIntent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: DonationIntentStatus
    message: str | None
    need_id: int
    need_title: str = Field(validation_alias=AliasPath("need", "title"))
    institution: IntentInstitution = Field(validation_alias=AliasPath("need", "institution"))
    donor_id: int
    contacted_at: datetime | None
    scheduled_for: datetime | None
    delivered_at: datetime | None
    received_at: datetime | None
    cancelled_at: datetime | None
    cancelled_by: str | None
    created_at: datetime
