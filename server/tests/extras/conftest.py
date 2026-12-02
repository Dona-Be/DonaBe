from collections.abc import Iterator

import pytest

from tests.support.world import World, open_world


@pytest.fixture
def world(migrated_database: None) -> Iterator[World]:
    # a clean database and fresh limiters for each test
    with open_world() as world:
        yield world
