import re
from collections.abc import Callable
from typing import Any

from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute, RouteContext, iter_route_contexts

from src.main import app

PATH_PARAMETER = re.compile(r"\{[^}]+\}")


def api_routes() -> list[RouteContext]:
    # app.routes keeps each included router whole, so walk into them
    contexts = iter_route_contexts(app.routes)
    return [route for route in contexts if isinstance(route.original_route, APIRoute)]


def uses(route: RouteContext, dependency: Callable[..., Any]) -> bool:
    return _depends_on(route.dependant, dependency)


def calls(route: RouteContext) -> list[tuple[str, str]]:
    # every path parameter is worth 1
    path = PATH_PARAMETER.sub("1", route.path)
    return [(method, path) for method in sorted(route.methods)]


def _depends_on(dependant: Dependant, dependency: Callable[..., Any]) -> bool:
    return any(
        child.call is dependency or _depends_on(child, dependency)
        for child in dependant.dependencies
    )
