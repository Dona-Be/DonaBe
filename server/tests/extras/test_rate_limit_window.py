# without the window a blocked account stayed blocked forever
import time

import pytest

from src.api.rate_limits import RateLimiter
from tests.support.fakes import FakeClock


def test_the_limit_counts_per_key_and_a_new_window_forgets(monkeypatch: pytest.MonkeyPatch) -> None:
    # each reading of the clock adds one second, the fifth one ends the window
    monkeypatch.setattr(time, "monotonic", FakeClock().monotonic)
    limiter = RateLimiter(max_attempts=2, window_seconds=4)

    attempts = [limiter.count_attempt(key) for key in ("ana", "ana", "ana", "maria", "ana")]

    assert attempts == [True, True, False, True, True]


def test_the_window_lasts_its_length_from_any_start(monkeypatch: pytest.MonkeyPatch) -> None:
    # the real monotonic clock rarely starts near zero
    clock = FakeClock()
    clock.now = 99.0
    monkeypatch.setattr(time, "monotonic", clock.monotonic)
    limiter = RateLimiter(max_attempts=1, window_seconds=2)

    attempts = [limiter.count_attempt("ana") for _ in range(3)]

    assert attempts == [True, False, True]


def test_a_full_limiter_refuses_new_keys_until_one_leaves() -> None:
    limiter = RateLimiter(max_attempts=2, window_seconds=60, max_keys=2)

    attempts = [limiter.count_attempt(key) for key in ("ana", "bia", "caio", "ana")]

    assert attempts == [True, True, False, True]
    assert [limiter.is_blocked("caio"), limiter.is_blocked("bia")] == [True, False]
    limiter.undo_attempt("bia")
    assert limiter.count_attempt("caio")
