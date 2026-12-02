# rows written straight to the database, only for the extras
from typing import NamedTuple

from geoalchemy2 import WKTElement
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus, NeedStatus, Verdict
from src.domain.user_profile import UserProfile
from src.models import Base
from src.models.donation_intent import DonationIntent
from src.models.institution import Association, Institution
from src.models.need import Need
from src.models.user import Donor, Manager

# the points go due north of the home of Maria, on Avenida Paulista
HOME_LATITUDE, HOME_LONGITUDE = -23.5632188, -46.6542596
KM_PER_DEGREE = 110.75


class InstitutionRow(NamedTuple):
    legal_name: str
    cnpj: str
    km_north: float | None
    verdict: Verdict


def point_north(km_north: float | None) -> WKTElement | None:
    if km_north is None:
        return None
    latitude = HOME_LATITUDE + km_north / KM_PER_DEGREE
    return WKTElement(f"POINT({HOME_LONGITUDE} {latitude})", srid=4326)


def saved[Row: Base](db: Session, row: Row) -> Row:
    db.add(row)
    db.commit()
    return row


def maria_at(db: Session, km_north: float | None) -> Donor:
    profile = UserProfile(email="maria@exemplo.com", name="Maria", picture_url=None)
    return saved(db, Donor.from_profile(profile, location=point_north(km_north)))


def institution_of(db: Session, manager: Manager, row: InstitutionRow) -> Institution:
    institution = Association(
        cnpj=row.cnpj,
        legal_name=row.legal_name,
        street="Avenida Paulista",
        number="1000",
        neighborhood="Bela Vista",
        city="São Paulo",
        state="SP",
        postal_code="01310200",
        location=point_north(row.km_north),
        verdict=row.verdict,
        reasons=[],
        cnpj_data={},
        manager=manager,
    )
    return saved(db, institution)


def open_need(db: Session, institution: Institution, title: str = "Ração") -> Need:
    need = Need(institution=institution, title=title, description="Doação", status=NeedStatus.OPEN)
    return saved(db, need)


def intent_of(db: Session, need: Need, donor: Donor) -> DonationIntent:
    intent = DonationIntent(need=need, donor=donor, status=DonationIntentStatus.REGISTERED)
    return saved(db, intent)
