from collections.abc import Iterator
from types import SimpleNamespace

import pytest

from tests.support.world import World, open_world


@pytest.fixture(scope="module")
def world(migrated_database: None) -> Iterator[World]:
    with open_world() as world:
        yield world


@pytest.fixture(scope="module")
def story() -> SimpleNamespace:
    # what a step leaves for the next ones of the same file
    return SimpleNamespace()
