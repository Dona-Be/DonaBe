from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "8529101ffb2c"
down_revision: str | None = "e19b7d63eb54"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("institutions", sa.Column("twitter", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("institutions", "twitter")
