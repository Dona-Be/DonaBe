from dataclasses import dataclass

from src.domain.exceptions import (
    InstitutionNotFoundError,
    IntentNotFoundError,
    NeedNotFoundError,
    NotIntentParticipantError,
)
from src.models.institution import Institution
from src.models.user import Donor, User
from src.repositories.institutions import InstitutionRepository
from src.repositories.intents import IntentRepository
from src.repositories.needs import NeedRepository

INSTITUTION_MESSAGE = (
    "Olá, {recipient}! Sou {sender} e vi a página de vocês no DonaBe. Como posso ajudar?"
)
NEED_MESSAGE = (
    "Olá, {recipient}! Sou {sender} e vi no DonaBe a necessidade {need}. Como posso ajudar?"
)
DONOR_INTENT_MESSAGE = (
    "Olá, {recipient}! Sou {sender} e registrei no DonaBe meu interesse em doar para a "
    "necessidade {need}."
)
MANAGER_INTENT_MESSAGE = (
    "Olá, {recipient}! Aqui é {sender}, da instituição {institution}. Vi no DonaBe seu "
    "interesse em doar para a necessidade {need}."
)


@dataclass(frozen=True)
class Contact:
    recipient_name: str
    phone: str | None
    message: str


def display_name(institution: Institution) -> str:
    return institution.trade_name or institution.legal_name


class ContactService:
    def __init__(
        self,
        institutions: InstitutionRepository,
        needs: NeedRepository,
        intents: IntentRepository,
    ) -> None:
        self._institutions = institutions
        self._needs = needs
        self._intents = intents

    def for_institution(self, donor: Donor, institution_id: int, need_id: int | None) -> Contact:
        institution = self._institutions.find_by_id(institution_id)
        if institution is None:
            raise InstitutionNotFoundError()
        recipient = display_name(institution)
        if need_id is None:
            message = INSTITUTION_MESSAGE.format(recipient=recipient, sender=donor.name)
        else:
            need = self._needs.find_by_id(need_id)
            if need is None or need.institution_id != institution.id:
                raise NeedNotFoundError()
            message = NEED_MESSAGE.format(recipient=recipient, sender=donor.name, need=need.title)
        return Contact(recipient, institution.phone, message)

    def for_intent(self, user: User, intent_id: int) -> Contact:
        intent = self._intents.find_by_id(intent_id)
        if intent is None:
            raise IntentNotFoundError()
        need = intent.need
        institution = need.institution
        institution_name = display_name(institution)
        if user.id == intent.donor_id:
            message = DONOR_INTENT_MESSAGE.format(
                recipient=institution_name, sender=user.name, need=need.title
            )
            return Contact(institution_name, institution.phone, message)
        if user.id == institution.manager_id:
            donor = intent.donor
            message = MANAGER_INTENT_MESSAGE.format(
                recipient=donor.name,
                sender=user.name,
                institution=institution_name,
                need=need.title,
            )
            return Contact(donor.name, donor.phone, message)
        raise NotIntentParticipantError()
