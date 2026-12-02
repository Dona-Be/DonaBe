import threading

from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

# OWASP minimum with 19 MiB per hash, so it fits the server memory
password_hash = PasswordHash((Argon2Hasher(memory_cost=19456, time_cost=2, parallelism=1),))
# each hash allocates its memory cost, so this bounds the peak
ARGON2_SLOTS = threading.BoundedSemaphore(4)


def hash_password(password: str) -> str:
    with ARGON2_SLOTS:
        return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    with ARGON2_SLOTS:
        return password_hash.verify(password, hashed_password)


# checked for accounts without a password, so the answer takes as long
DUMMY_HASH = hash_password("a password that never matches")
