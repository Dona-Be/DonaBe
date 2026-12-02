from datetime import datetime
from typing import TYPE_CHECKING, Any, ClassVar

from geoalchemy2 import Geography, WKBElement
from sqlalchemy import ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from src.domain.cep import normalize_cep
from src.domain.enums import Cause, InstitutionType, NeedStatus, Verdict
from src.domain.phone import validate_cellphone_or_landline
from src.domain.search import HIDDEN_VERDICTS
from src.models.base import Base, created_at_column, enum_type
from src.models.need import Need

if TYPE_CHECKING:
    from src.models.user import Manager, User

WGS84_SRID = 4326
METERS_PER_KM = 1000
CAUSES_INDEX = "ix_institutions_causes"
EMPTY_LIST = "{}"
OPTIONAL_TEXTS = (
    "trade_name",
    "description",
    "complement",
    "website",
    "instagram",
    "facebook",
    "twitter",
)


class Institution(Base):
    __tablename__ = "institutions"
    __table_args__ = (Index(CAUSES_INDEX, "causes", postgresql_using="gin"),)
    # Single-table inheritance, the type column decides which subclass a row becomes, and
    # Institution itself is never instantiated.
    __mapper_args__ = {"polymorphic_on": "type", "polymorphic_abstract": True}

    type_description: ClassVar[str]
    suggested_causes: ClassVar[tuple[Cause, ...]]

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[InstitutionType] = mapped_column(enum_type(InstitutionType))
    cnpj: Mapped[str] = mapped_column(String(14), unique=True)
    legal_name: Mapped[str]
    trade_name: Mapped[str | None]
    description: Mapped[str | None]
    causes: Mapped[list[Cause]] = mapped_column(ARRAY(enum_type(Cause)), server_default=EMPTY_LIST)
    street: Mapped[str]
    number: Mapped[str]
    complement: Mapped[str | None]
    neighborhood: Mapped[str]
    city: Mapped[str]
    state: Mapped[str] = mapped_column(String(2))
    postal_code: Mapped[str] = mapped_column(String(8))
    location: Mapped[WKBElement | None] = mapped_column(
        Geography(geometry_type="POINT", srid=WGS84_SRID)
    )
    phone: Mapped[str | None]
    contact_email: Mapped[str | None]
    website: Mapped[str | None]
    instagram: Mapped[str | None]
    facebook: Mapped[str | None]
    twitter: Mapped[str | None]
    verdict: Mapped[Verdict] = mapped_column(enum_type(Verdict))
    reasons: Mapped[list[str]] = mapped_column(ARRAY(String))
    cnpj_data: Mapped[dict[str, Any]] = mapped_column(JSONB, deferred=True)
    manager_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = created_at_column()

    manager: Mapped["Manager"] = relationship(back_populates="institutions")
    open_needs: Mapped[list[Need]] = relationship(
        primaryjoin=lambda: (
            (Need.institution_id == Institution.id) & (Need.status == NeedStatus.OPEN)
        ),
        order_by=Need.id,
        viewonly=True,
    )

    @validates(*OPTIONAL_TEXTS)
    def _empty_text_means_none(self, _key: str, text: str | None) -> str | None:
        # A PATCH sends an empty text to remove the saved one.
        return text or None

    @validates("phone")
    def _keep_only_phone_digits(self, _key: str, phone: str | None) -> str | None:
        if phone is None:
            return None
        return validate_cellphone_or_landline(phone)

    @validates("postal_code")
    def _validate_postal_code(self, _key: str, postal_code: str | None) -> str | None:
        if postal_code is None:
            return None
        return normalize_cep(postal_code)

    def is_managed_by(self, user: "User | None") -> bool:
        return user is not None and user.id == self.manager_id

    def is_hidden_from(self, user: "User | None") -> bool:
        return self.verdict in HIDDEN_VERDICTS and not self.is_managed_by(user)


class Association(Institution):
    __mapper_args__ = {"polymorphic_identity": InstitutionType.ASSOCIATION}

    type_description = "Associação privada"
    suggested_causes = (Cause.CHILDREN_AND_TEENAGERS, Cause.PEOPLE_WITH_DISABILITIES, Cause.ANIMALS)


class Foundation(Institution):
    __mapper_args__ = {"polymorphic_identity": InstitutionType.FOUNDATION}

    type_description = "Fundação privada"
    suggested_causes = (Cause.HEALTH, Cause.EDUCATION, Cause.ENVIRONMENT)


class ReligiousOrganization(Institution):
    __mapper_args__ = {"polymorphic_identity": InstitutionType.RELIGIOUS_ORGANIZATION}

    type_description = "Organização religiosa"
    suggested_causes = (Cause.HUNGER_RELIEF, Cause.HOMELESS_PEOPLE, Cause.ELDERLY)
