# a forged session cookie opened a session or gave 500
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from src.core.config import settings
from tests.support.world import World


def access_as_pending_signup(ana: TestClient) -> tuple[str, str]:
    return "pending_signup", ana.cookies["access_token"]


def user_id_over_the_database_range(_: TestClient) -> tuple[str, str]:
    expires = datetime.now(UTC) + timedelta(hours=1)
    claims = {"purpose": "access", "ver": 1, "exp": expires, "sub": "2147483648"}
    return "access_token", jwt.encode(claims, settings.JWT_SECRET_KEY, algorithm="HS256")


@pytest.mark.parametrize(
    ("forge", "path", "detail"),
    [
        (
            access_as_pending_signup,
            "/api/profiles/me",
            "Nenhum cadastro pendente. Entre ou crie sua conta novamente.",
        ),
        (user_id_over_the_database_range, "/api/auth/me", "Você precisa entrar para continuar."),
    ],
    ids=["another purpose", "user id 2^31"],
)
def test_a_forged_session_cookie_is_not_a_session(
    world: World, forge: Callable[[TestClient], tuple[str, str]], path: str, detail: str
) -> None:
    name, token = forge(world.manager("Ana"))
    stranger = world.visitor()
    stranger.cookies.set(name, token)

    response = stranger.get(path)

    assert [response.status_code, response.json()] == [401, {"detail": detail}]
