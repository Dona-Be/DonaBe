from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e19b7d63eb54"
down_revision: str | None = "c443bdbda40f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("hashed_password", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "hashed_password")
