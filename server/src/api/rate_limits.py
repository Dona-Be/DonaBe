import ipaddress
import threading
import time
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status

from src.api.authentication import CurrentManager, ProfileOwner
from src.domain.exceptions import InvalidCredentialsError

TOO_MANY_ATTEMPTS_MESSAGE = "Muitas tentativas. Tente novamente mais tarde."
MINUTE = 60
# the longest IPv6, without it ip_address accepts an endless zone
MAX_IP_LENGTH = 45
# a full limiter refuses new keys, so forged addresses cannot fill memory
MAX_KEYS = 10_000


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int, max_keys: int = MAX_KEYS) -> None:
        self._max_attempts = max_attempts
        self._window_seconds = window_seconds
        self._max_keys = max_keys
        self._lock = threading.Lock()
        self._attempts: Counter[str] = Counter()
        self._window_end = 0.0

    def count_attempt(self, key: str) -> bool:
        with self._lock:
            self._start_new_window_if_ended()
            if self._is_new_key_refused(key):
                return False
            self._attempts[key] += 1
            return self._attempts[key] <= self._max_attempts

    def is_blocked(self, key: str) -> bool:
        with self._lock:
            self._start_new_window_if_ended()
            return self._is_new_key_refused(key) or self._attempts[key] >= self._max_attempts

    def undo_attempt(self, key: str) -> None:
        with self._lock:
            self._start_new_window_if_ended()
            self._attempts[key] -= 1
            if self._attempts[key] <= 0:
                # an emptied key leaves, which frees room for a new one
                del self._attempts[key]

    def reset(self) -> None:
        with self._lock:
            self._attempts.clear()

    def _is_new_key_refused(self, key: str) -> bool:
        return key not in self._attempts and len(self._attempts) >= self._max_keys

    def _start_new_window_if_ended(self) -> None:
        now = time.monotonic()
        # One window for every key, so the memory empties when it ends
        if now >= self._window_end:
            self._attempts.clear()
            self._window_end = now + self._window_seconds


# Kept in memory, which is enough while the API runs as a single process.
CEP_LOOKUPS_PER_ACCOUNT = RateLimiter(max_attempts=20, window_seconds=60 * 60)
CNPJ_LOOKUPS_PER_ACCOUNT = RateLimiter(max_attempts=20, window_seconds=60 * 60)
# with the address in the key, a stranger guessing cannot lock the owner out
LOGIN_FAILURES_PER_EMAIL_AND_IP = RateLimiter(max_attempts=5, window_seconds=15 * MINUTE)
# whatever the address, an account takes at most this many wrong passwords
LOGIN_FAILURES_PER_EMAIL = RateLimiter(max_attempts=50, window_seconds=15 * MINUTE)
# loose on purpose, a whole class can share one address
LOGIN_FAILURES_PER_IP = RateLimiter(max_attempts=30, window_seconds=15 * MINUTE)
SIGNUPS_PER_IP = RateLimiter(max_attempts=50, window_seconds=60 * MINUTE)
ALL_LIMITERS = (
    CEP_LOOKUPS_PER_ACCOUNT,
    CNPJ_LOOKUPS_PER_ACCOUNT,
    LOGIN_FAILURES_PER_EMAIL_AND_IP,
    LOGIN_FAILURES_PER_EMAIL,
    LOGIN_FAILURES_PER_IP,
    SIGNUPS_PER_IP,
)


def too_many_attempts() -> HTTPException:
    return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, TOO_MANY_ATTEMPTS_MESSAGE)


def limit_cep_lookups(owner: ProfileOwner) -> None:
    if not CEP_LOOKUPS_PER_ACCOUNT.count_attempt(owner.email):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, TOO_MANY_ATTEMPTS_MESSAGE)


def limit_cnpj_lookups(manager: CurrentManager) -> None:
    if not CNPJ_LOOKUPS_PER_ACCOUNT.count_attempt(manager.email):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, TOO_MANY_ATTEMPTS_MESSAGE)


def ip_or_empty(text: str) -> str:
    text = text.strip()
    if len(text) > MAX_IP_LENGTH:
        return ""
    try:
        return str(ipaddress.ip_address(text))
    except ValueError:
        return ""


def get_ip_key(request: Request) -> str:
    # behind the Vercel rewrite the first forwarded address is the visitor
    forwarded_ip = ip_or_empty(request.headers.get("x-forwarded-for", "").split(",", 1)[0])
    # set by Cloudflare, so a forged header only gets a new key of its own
    connected_ip = ip_or_empty(request.headers.get("cf-connecting-ip", ""))
    if forwarded_ip or connected_ip:
        return f"{forwarded_ip}|{connected_ip}"
    return request.client.host if request.client is not None else ""


IpKey = Annotated[str, Depends(get_ip_key)]


def limit_signups(ip_key: str) -> None:
    if not SIGNUPS_PER_IP.count_attempt(ip_key):
        raise too_many_attempts()


@contextmanager
def limit_login_failures(email: str, ip_key: str) -> Iterator[None]:
    # only wrong passwords count per address, so a class is not blocked
    if LOGIN_FAILURES_PER_IP.is_blocked(ip_key):
        raise too_many_attempts()
    attempt_key = f"{email}|{ip_key}"
    # counted before argon2, so simultaneous requests cannot pass the limit
    if not LOGIN_FAILURES_PER_EMAIL_AND_IP.count_attempt(attempt_key):
        raise too_many_attempts()
    if not LOGIN_FAILURES_PER_EMAIL.count_attempt(email):
        # refused per account, so the attempt per address is taken back
        LOGIN_FAILURES_PER_EMAIL_AND_IP.undo_attempt(attempt_key)
        raise too_many_attempts()
    try:
        yield
    except InvalidCredentialsError:
        LOGIN_FAILURES_PER_IP.count_attempt(ip_key)
        raise
    except Exception:
        # a server error is not a wrong password
        undo_login_attempt(attempt_key, email)
        raise
    undo_login_attempt(attempt_key, email)


def undo_login_attempt(attempt_key: str, email: str) -> None:
    LOGIN_FAILURES_PER_EMAIL_AND_IP.undo_attempt(attempt_key)
    LOGIN_FAILURES_PER_EMAIL.undo_attempt(email)
