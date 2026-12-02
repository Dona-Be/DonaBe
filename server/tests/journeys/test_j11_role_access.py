from collections.abc import Callable
from typing import Any

import pytest
from authlib.integrations.base_client import OAuthError
from fastapi.routing import RouteContext
from fastapi.testclient import TestClient as Client

from src.api.authentication import get_current_donor, get_current_manager
from tests.support.routes import api_routes, calls, uses
from tests.support.world import World

Key = tuple[str, str]
Answers = dict[Key, tuple[int, object]]
LOGIN = "Você precisa entrar para continuar."
NO_SIGNUP = "Nenhum cadastro pendente. Entre ou crie sua conta novamente."
# no institution exists in this world, so its public pages answer 404
PUBLIC = {
    ("GET", "/api/health"): 200,
    ("POST", "/api/auth/logout"): 204,
    ("GET", "/api/auth/login/google"): 302,
    ("GET", "/api/auth/callback/google"): 307,
    ("POST", "/api/auth/register"): 422,
    ("POST", "/api/auth/login"): 422,
    ("GET", "/api/institutions/{institution_id}"): 404,
    ("GET", "/api/institutions/{institution_id}/needs"): 404,
}
PENDING_SIGNUP = [
    ("GET", "/api/profiles/me"),
    ("POST", "/api/profiles/donor"),
    ("POST", "/api/profiles/manager"),
]
ROLES = [
    ("maria", get_current_manager, "Acesso permitido apenas para gestores."),
    ("ana", get_current_donor, "Acesso permitido apenas para doadores."),
]

# the three are born first, in this order
pytestmark = pytest.mark.usefixtures("maria", "ana", "joana")


def sweep(client: Client, routes: list[RouteContext]) -> Answers:
    # each answer is the status and, for a refusal, its message
    answers: Answers = {}
    for route in routes:
        for method, path in calls(route):
            response = client.request(method, path)
            refused = response.status_code in {401, 403}
            detail = response.json()["detail"] if refused else None
            answers[method, route.path] = (response.status_code, detail)
    return answers


@pytest.fixture(scope="module")
def maria(world: World) -> Client:
    return world.donor("Maria")


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def joana(world: World) -> Client:
    return world.pending("Joana")


def test_anonymous_visitor_must_log_in_on_every_private_route(world: World) -> None:
    # the sweep calls the callback, so queue a Google refusal for it
    world.google.fail_next(OAuthError(error="access_denied"))
    answers = sweep(world.visitor(), api_routes())
    expected: Answers = dict.fromkeys(answers, (401, LOGIN))
    expected |= dict.fromkeys(PENDING_SIGNUP, (401, NO_SIGNUP))
    expected |= {key: (status, None) for key, status in PUBLIC.items()}
    assert answers == expected


@pytest.mark.parametrize(
    ("who", "dependency", "detail"),
    ROLES,
    ids=["donor-on-manager-routes", "manager-on-donor-routes"],
)
def test_each_role_is_kept_out_of_the_other_role_routes(
    request: pytest.FixtureRequest, who: str, dependency: Callable[..., Any], detail: str
) -> None:
    client: Client = request.getfixturevalue(who)
    answers = sweep(client, [route for route in api_routes() if uses(route, dependency)])
    assert answers
    assert answers == dict.fromkeys(answers, (403, detail))


def test_pending_signup_opens_no_private_route(joana: Client) -> None:
    declared = {*PUBLIC, *PENDING_SIGNUP}
    private = [
        route
        for route in api_routes()
        if declared.isdisjoint((method, route.path) for method in route.methods)
    ]
    answers = sweep(joana, private)
    assert {("PATCH", "/api/profiles/me"), ("GET", "/api/auth/me")} <= answers.keys()
    assert answers == dict.fromkeys(answers, (401, LOGIN))


def test_unknown_path_or_method_answers_in_portuguese(world: World) -> None:
    visitor = world.visitor()
    missing = visitor.get("/api/nao-existe")
    wrong = visitor.delete("/api/health")
    assert [missing.status_code, missing.json()] == [404, {"detail": "Recurso não encontrado."}]
    assert [wrong.status_code, wrong.json()] == [405, {"detail": "Método não permitido."}]
    assert wrong.headers["allow"] == "GET"
