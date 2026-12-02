from typing import Any

from sqlalchemy import Executable, func, select
from sqlalchemy.orm import Session

from src.core.database import engine
from src.models import Base


class Reads:
    # what a test reads from the database, always a new session

    def scalar(self, statement: Executable) -> Any:
        with Session(engine) as session:
            return session.scalar(statement)

    def count(self, model: type[Base]) -> int:
        return self.scalar(select(func.count()).select_from(model))

    def point(self, model: Any, *where: Any) -> str | None:
        return self.scalar(select(func.ST_AsText(model.location)).where(*where))

    def session(self) -> Session:
        return Session(engine)
