import pytest
from psycopg.errors import LockNotAvailable
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from src.domain.enums import DonationIntentStatus
from src.domain.exceptions import ActiveIntentAlreadyExistsError
from src.models.donation_intent import DonationIntent
from src.repositories.intents import SqlAlchemyIntentRepository
from tests.models.helpers import register_intent, save_donor, save_need


def test_finding_an_intent_for_update_locks_its_row(db_session: Session) -> None:
    intent = register_intent(db_session, save_need(db_session), save_donor(db_session))

    SqlAlchemyIntentRepository(db_session).find_for_update(intent.id)

    query = select(DonationIntent).where(DonationIntent.id == intent.id)
    lock_now = query.with_for_update(nowait=True)
    with Session(db_session.get_bind()) as other, pytest.raises(OperationalError) as error:
        other.execute(lock_now)
    assert isinstance(error.value.orig, LockNotAvailable)


def test_adding_a_second_active_intent_raises_the_conflict_error(db_session: Session) -> None:
    need = save_need(db_session)
    donor = save_donor(db_session)
    register_intent(db_session, need, donor)
    repeated = DonationIntent(need=need, donor=donor, status=DonationIntentStatus.REGISTERED)

    with pytest.raises(ActiveIntentAlreadyExistsError):
        SqlAlchemyIntentRepository(db_session).add(repeated)
