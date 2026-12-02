import pytest
from fastapi.testclient import TestClient as Client

from tests.support.companies import SIXTEEN_CNPJS
from tests.support.search import SEARCH, found, names
from tests.support.world import World, reason

SAUDE, ABRIGO, CRECHE = "Instituto Saúde Já", "Abrigo Amigo", "Fundação Creche Sol"
LAR, DISTANTE = "Lar 100% Idosos", "Saúde Distante"
NONPROFIT = "CNPJ verificado: entidade sem fins lucrativos"
CHARITY = "CNPJ verificado: provável instituição beneficente"
HEALTH, ANIMALS = "Atende sua causa: Saúde", "Atende sua causa: Animais"
NUL = "Value error, must not contain the NUL character"
NAMED = [
    ("30000001000105", ["health"]),
    ("30000002000141", ["animals", "health"]),
    ("30000003000196", ["children_and_teenagers", "education"]),
    ("30000004000130", ["elderly"]),
    ("30000005000185", ["health"]),
]
INVALID = [
    ("max_distance_km=0", ["greater_than", ["query", "max_distance_km"]]),
    ("max_distance_km=20.01", ["less_than_equal", ["query", "max_distance_km"]]),
    ("cause=animals", ["extra_forbidden", ["query", "cause"]]),
    ("page=2147483648", ["less_than_equal", ["query", "page"]]),
]
BEST = [
    [ABRIGO, 60, ["Fica a até 5 km de você", ANIMALS, HEALTH, NONPROFIT]],
    [SAUDE, 55, ["Fica a até 2 km de você", HEALTH, NONPROFIT]],
    [DISTANTE, 35, [HEALTH, CHARITY]],
    [LAR, 30, ["Fica a até 10 km de você", CHARITY]],
    [CRECHE, 20, ["Fica a até 10 km de você", NONPROFIT]],
]
FILTERS = [({"causes": ["animals", "elderly"]}, [ABRIGO, LAR]), ({"q": " SAO JOSE "}, [ABRIGO])]
STRATEGIES = ["nearest", "best_match", "cause_text"]
NEAREST, BEST_ORDER = [SAUDE, ABRIGO, CRECHE, LAR], [ABRIGO, SAUDE, LAR, CRECHE]


@pytest.fixture(scope="module")
def maria(world: World) -> Client:
    return world.donor("Maria")


@pytest.fixture(scope="module")
def ana(world: World) -> Client:
    return world.manager("Ana")


@pytest.fixture(scope="module")
def bruno(world: World) -> Client:
    return world.manager("Bruno")


@pytest.fixture(scope="module", autouse=True)
def cast(world: World, maria: Client, ana: Client, bruno: Client) -> None:
    for cnpj, causes in NAMED:
        world.institution(ana, cnpj, causes=causes)


@pytest.fixture(scope="module")
def sixteen(world: World, bruno: Client) -> None:
    world.register_many(bruno, SIXTEEN_CNPJS)


def test_nearest_lists_the_default_radius_nearest_first(maria: Client) -> None:
    page = found(maria)
    first = page["results"][0]
    assert first.pop("distance_km") == pytest.approx(1.9, abs=0.05)
    assert first == {
        "trade_name": None,
        "score": None,
        "id": 1,
        "type": "association",
        "legal_name": SAUDE,
        "causes": ["health"],
        "verdict": "nonprofit",
        "match_reasons": [],
        "open_needs_count": 0,
    }
    assert [names(page), page["results"][2]["type"]] == [NEAREST, "foundation"]
    assert page["has_more"] is False


@pytest.mark.parametrize(("query", "expected"), INVALID)
def test_invalid_search_parameters_are_refused(maria: Client, query: str, expected: object) -> None:
    response = maria.get(f"{SEARCH}?{query}")
    assert [response.status_code, reason(response)] == [422, expected]


def test_nul_in_the_name_is_refused(maria: Client) -> None:
    response = maria.get(f"{SEARCH}?strategy=cause_text&q=a%00b")
    detail = response.json()["detail"][0]
    assert [response.status_code, detail["loc"], detail["msg"]] == [422, ["query", "q"], NUL]


def test_best_match_scores_band_cause_and_verdict(maria: Client) -> None:
    page = found(maria, strategy="best_match", max_distance_km=20)
    shown = [[item["legal_name"], item["score"], item["match_reasons"]] for item in page["results"]]
    assert shown == BEST


@pytest.mark.parametrize(("params", "expected"), FILTERS)
def test_cause_text_filters_by_causes_and_name(maria: Client, params: dict, expected: list) -> None:
    assert names(found(maria, strategy="cause_text", **params)) == expected


def test_like_wildcards_in_q_are_plain_text(maria: Client) -> None:
    assert [names(found(maria, strategy="cause_text", q=q)) for q in ("%", "_")] == [[LAR], []]


def test_only_cause_text_uses_causes_and_q(maria: Client) -> None:
    lists = [names(found(maria, strategy=s, causes=["health"], q="saude")) for s in STRATEGIES[:2]]
    assert lists == [NEAREST, BEST_ORDER]


def test_open_needs_count_follows_the_needs(world: World, ana: Client, maria: Client) -> None:
    world.need(ana, 1, "Luvas")
    seringas, mascaras = (world.need(ana, 1, title)["id"] for title in ("Seringas", "Máscaras"))
    assert ana.post(f"/api/needs/{seringas}/fulfill").status_code == 200
    assert ana.post(f"/api/needs/{mascaras}/close").status_code == 200
    pages = [found(maria, strategy=strategy) for strategy in STRATEGIES]
    counts = [{r["legal_name"]: r["open_needs_count"] for r in page["results"]} for page in pages]
    assert counts == [{SAUDE: 1, ABRIGO: 0, CRECHE: 0, LAR: 0}] * 3


@pytest.mark.usefixtures("sixteen")
@pytest.mark.parametrize("strategy", ["nearest", "best_match"])
def test_each_page_has_20_institutions(maria: Client, strategy: str) -> None:
    fits = found(maria, strategy=strategy, max_distance_km=13)
    first, second, third = (
        found(maria, strategy=strategy, max_distance_km=20, page=number) for number in (1, 2, 3)
    )
    assert [len(fits["results"]), fits["has_more"]] == [20, False]
    assert [len(first["results"]), first["has_more"]] == [20, True]
    assert names(first)[5:] == [f"Instituição {number:02d}" for number in range(1, 16)]
    assert [names(second), second["has_more"]] == [["Instituição 16"], False]
    assert third == {"results": [], "has_more": False}


def test_the_name_may_start_the_legal_name(maria: Client) -> None:
    assert names(found(maria, strategy="cause_text", q="abrigo")) == [ABRIGO]
