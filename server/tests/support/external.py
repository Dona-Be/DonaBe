from collections import Counter
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager

import httpx2

Answer = httpx2.Response | Exception
# each host gives the api, the path before the key and the name in failures
ROUTES = {
    "cep.awesomeapi.com.br": ("awesomeapi", "/json/", "AwesomeAPI"),
    "brasilapi.com.br": ("brasilapi", "/api/cep/v2/", "BrasilAPI"),
    "open.cnpja.com": ("cnpja", "/office/", "CNPJá"),
}


DOWN = "Um serviço externo não respondeu. Tente novamente em alguns minutos."
LIMITED = "O limite de consultas a um serviço externo foi atingido. Tente novamente mais tarde."
Asked = Counter[tuple[str, str]]


def both_apis(cep: str) -> Asked:
    # one request to each CEP API, as when the lookup passes to the fallback
    return Counter({("awesomeapi", cep): 1, ("brasilapi", cep): 1})


def outcome(response: httpx2.Response, asked: Asked) -> list[object]:
    # what a step checks of a request, status, body and external requests
    return [response.status_code, response.json(), asked]


class FakeExternalApis:
    def __init__(
        self,
        awesomeapi: Mapping[str, Answer],
        brasilapi: Mapping[str, Answer],
        cnpja: Mapping[str, Answer],
    ) -> None:
        self._answers = {"awesomeapi": awesomeapi, "brasilapi": brasilapi, "cnpja": cnpja}
        self._asked: Counter[tuple[str, str]] = Counter()

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        # an AssertionError is no httpx2 error, so the app cannot make it a 503
        if request.url.host not in ROUTES:
            raise AssertionError(f"no fake API answers the host {request.url.host}")
        api, prefix, name = ROUTES[request.url.host]
        key = request.url.path.removeprefix(prefix)
        answers = self._answers[api]
        if not request.url.path.startswith(prefix) or key not in answers:
            raise AssertionError(f"{name} has no answer declared for {key}")
        self._asked[api, key] += 1
        answer = answers[key]
        if isinstance(answer, Exception):
            # one exception serves every request, so drop its old traceback
            raise answer.with_traceback(None)
        return httpx2.Response(answer.status_code, headers=answer.headers, content=answer.content)

    def client(self) -> httpx2.Client:
        # No timeout here, so the connectors must set their own
        return httpx2.Client(transport=httpx2.MockTransport(self.handle), timeout=None)

    @contextmanager
    def counting(self) -> Iterator[Counter[tuple[str, str]]]:
        before = self._asked.copy()
        asked: Counter[tuple[str, str]] = Counter()
        yield asked
        asked.update(self._asked - before)

    def outcome_of(self, send: Callable[[], httpx2.Response]) -> list[object]:
        # one request as a step checks it, with the external requests it made
        with self.counting() as asked:
            response = send()
        return outcome(response, asked)
