import pytest
from psycopg.errors import LockNotAvailable
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from src.domain.enums import NeedStatus
from src.models.need import Need
from src.repositories.needs import SqlAlchemyNeedRepository
from tests.models.helpers import add_needs, new_institution, save_need


def test_counts_only_the_open_needs_of_the_institutions_asked_for(db_session: Session) -> None:
    # save_need leaves one open need in the first institution.
    first = save_need(db_session).institution
    add_needs(db_session, first, NeedStatus.OPEN, NeedStatus.FULFILLED, NeedStatus.CLOSED)
    without_open = new_institution(first.manager)
    without_open.cnpj = "00000000000001"
    add_needs(db_session, without_open, NeedStatus.FULFILLED)
    not_asked = new_institution(first.manager)
    not_asked.cnpj = "00000000000002"
    add_needs(db_session, not_asked, NeedStatus.OPEN)

    counts = SqlAlchemyNeedRepository(db_session).count_open_by_institution(
        [first.id, without_open.id]
    )

    assert counts == {first.id: 2}


def test_finding_a_need_for_update_locks_its_row(db_session: Session) -> None:
    need = save_need(db_session)

    SqlAlchemyNeedRepository(db_session).find_for_update(need.id)

    lock_now = select(Need).where(Need.id == need.id).with_for_update(nowait=True)
    with Session(db_session.get_bind()) as other, pytest.raises(OperationalError) as error:
        other.execute(lock_now)
    assert isinstance(error.value.orig, LockNotAvailable)
