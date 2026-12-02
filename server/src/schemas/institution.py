from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.domain.enums import Cause, InstitutionType, SearchStrategyName, Verdict
from src.domain.limits import MAX_INTEGER
from src.domain.search import DEFAULT_SEARCH_RADIUS_KM, MAX_SEARCH_RADIUS_KM, SearchFilters
from src.schemas.text import StrictText

MAX_TEXT_LENGTH = 200
MAX_DESCRIPTION_LENGTH = 2000
STATE_FORMAT = r"^[A-Z]{2}$"
EMAIL_FORMAT = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
LINK_OR_EMPTY = r"^(https?://\S+)?$"

Text = Annotated[str, Field(max_length=MAX_TEXT_LENGTH)]
NonBlankText = Annotated[str, Field(pattern=r"\S", max_length=MAX_TEXT_LENGTH)]
Email = Annotated[str, Field(pattern=EMAIL_FORMAT, max_length=MAX_TEXT_LENGTH)]
Link = Annotated[str, Field(pattern=LINK_OR_EMPTY, max_length=MAX_TEXT_LENGTH)]


class InstitutionChanges(StrictText):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    trade_name: Text | None = None
    description: str | None = Field(default=None, max_length=MAX_DESCRIPTION_LENGTH)
    causes: list[Cause] | None = Field(default=None, max_length=len(Cause))
    phone: str | None = None
    contact_email: Email | None = None
    website: Link | None = None
    instagram: Link | None = None
    facebook: Link | None = None
    twitter: Link | None = None
    street: NonBlankText | None = None
    number: NonBlankText | None = None
    complement: Text | None = None
    neighborhood: NonBlankText | None = None
    city: NonBlankText | None = None
    state: str | None = Field(default=None, pattern=STATE_FORMAT)
    postal_code: str | None = None

    @field_validator("causes")
    @classmethod
    def keep_each_cause_once(cls, causes: list[Cause] | None) -> list[Cause] | None:
        return None if causes is None else list(dict.fromkeys(causes))


class NewInstitution(InstitutionChanges):
    cnpj: str
    phone: str
    contact_email: Email


class InstitutionPreview(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    type: InstitutionType
    cnpj: str
    legal_name: str
    trade_name: str | None
    street: str | None
    number: str | None
    complement: str | None
    neighborhood: str | None
    city: str
    state: str
    postal_code: str | None
    verdict: Verdict
    reasons: list[str]


class PublicInstitution(InstitutionPreview):
    id: int
    description: str | None
    causes: list[Cause]
    phone: str | None
    contact_email: str | None
    website: str | None
    instagram: str | None
    facebook: str | None
    twitter: str | None


class OpenNeed(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    quantity: str | None


class InstitutionPage(PublicInstitution):
    open_needs: list[OpenNeed]


class InstitutionSearch(StrictText):
    model_config = ConfigDict(extra="forbid")

    strategy: SearchStrategyName = SearchStrategyName.NEAREST
    max_distance_km: float = Field(default=DEFAULT_SEARCH_RADIUS_KM, gt=0, le=MAX_SEARCH_RADIUS_KM)
    causes: list[Cause] = Field(default_factory=list, max_length=len(Cause))
    q: str | None = Field(default=None, max_length=MAX_TEXT_LENGTH)
    page: int = Field(default=1, ge=1, le=MAX_INTEGER)

    def filters(self) -> SearchFilters:
        return SearchFilters(radius_km=self.max_distance_km, causes=tuple(self.causes), name=self.q)


class InstitutionSearchResult(BaseModel):
    id: int
    type: InstitutionType
    legal_name: str
    trade_name: str | None
    causes: list[Cause]
    verdict: Verdict
    distance_km: float
    score: int | None
    # Not "reasons", which explain the CNPJ verdict
    match_reasons: list[str]
    open_needs_count: int


class InstitutionSearchPage(BaseModel):
    results: list[InstitutionSearchResult]
    has_more: bool
