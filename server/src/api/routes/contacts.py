from typing import Annotated

from fastapi import APIRouter, Query

from src.api.authentication import CurrentDonor, CurrentUser
from src.api.dependencies import ContactServiceDep
from src.api.parameters import MAX_INTEGER, DatabaseId
from src.schemas.contact import PublicContact
from src.services.contacts import Contact

router = APIRouter(tags=["contacts"])

PHONE_FORMAT = "The phone has the country and area codes, and is null if not registered."


@router.get(
    "/institutions/{institution_id}/contact",
    response_model=PublicContact,
    summary="Read the WhatsApp contact of an institution",
    description=f"The message cites need_id, an open need of the institution. {PHONE_FORMAT}",
)
def read_institution_contact(
    institution_id: DatabaseId,
    donor: CurrentDonor,
    service: ContactServiceDep,
    need_id: Annotated[int, Query(ge=1, le=MAX_INTEGER)],
) -> Contact:
    return service.for_institution(donor, institution_id, need_id)


@router.get(
    "/intents/{intent_id}/contact",
    response_model=PublicContact,
    summary="Read the WhatsApp contact of the other side of an interest",
    description=(
        "The donor gets the institution and the manager gets the donor, whose phone is null "
        f"once the interest is cancelled. {PHONE_FORMAT}"
    ),
)
def read_intent_contact(
    intent_id: DatabaseId, user: CurrentUser, service: ContactServiceDep
) -> Contact:
    return service.for_intent(user, intent_id)
