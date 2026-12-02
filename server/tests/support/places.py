from typing import Any, NamedTuple

import httpx2

from tests.support.external import Answer


class Place(NamedTuple):
    city: str
    state: str
    district: str | None
    street: str | None
    lat: str | None = None
    lng: str | None = None


# each city gives its IBGE code, its area code and its time zone
CITIES = {
    "São Paulo": ("3550308", "11", "America/Sao_Paulo"),
    "Rio de Janeiro": ("3304557", "21", "America/Sao_Paulo"),
    "Belo Horizonte": ("3106200", "31", "America/Sao_Paulo"),
    "Rio Branco": ("1200401", "68", "America/Rio_Branco"),
    "Acrelândia": ("1200013", "68", "America/Rio_Branco"),
}


def awesome_body(cep: str, place: Place) -> dict[str, Any]:
    ibge, ddd, _ = CITIES[place.city]
    street = place.street or ""
    address_type, _, address_name = street.partition(" ")
    body = {
        "cep": cep,
        "address_type": address_type,
        "address_name": address_name,
        "address": street,
        "state": place.state,
        "district": place.district or "",
        "lat": place.lat,
        "lng": place.lng,
        "city": place.city,
        "city_ibge": ibge,
        "ddd": ddd,
    }
    # a None coordinate leaves the lat and lng keys out of the answer
    return {key: value for key, value in body.items() if value is not None}


def brasil_body(cep: str, place: Place) -> dict[str, Any]:
    ibge, _, time_zone = CITIES[place.city]
    location = None
    if place.lat:
        coordinates = {"longitude": place.lng, "latitude": place.lat}
        location = {"type": "Point", "coordinates": coordinates}
    return {
        "cep": cep,
        "state": place.state,
        "city": place.city,
        "neighborhood": place.district,
        "street": place.street,
        "service": "open-cep",
        "ibge": {"city": ibge, "state": ibge[:2]},
        "timezoneName": time_zone,
        "location": location,
    }


def awesome(cep: str, place: Place) -> httpx2.Response:
    return httpx2.Response(200, json=awesome_body(cep, place))


def brasil(cep: str, place: Place) -> httpx2.Response:
    return httpx2.Response(200, json=brasil_body(cep, place))


def awesome_not_found(cep: str) -> httpx2.Response:
    return httpx2.Response(
        404, json={"code": "not_found", "message": f"O CEP {cep} nao foi encontrado"}
    )


def timeout(api: str) -> httpx2.ReadTimeout:
    return httpx2.ReadTimeout(f"{api} did not answer in time")


PAULISTA = Place("São Paulo", "SP", "Bela Vista", "Avenida Paulista", "-23.5632188", "-46.6542596")
CLEMENTINO = Place(
    "São Paulo",
    "SP",
    "Vila Clementino",
    "Avenida Professor Ascendino Reis",
    "-23.5977183",
    "-46.6510956",
)
SE = Place("São Paulo", "SP", "Sé", "Praça da Sé", "-23.5500806", "-46.6340827")
ACRELANDIA = Place("Acrelândia", "AC", None, None, "-10.0763918", "-67.0586977")
RIO_BRANCO = Place("Rio Branco", "AC", None, None, "", "")
BELO_HORIZONTE = Place("Belo Horizonte", "MG", "Centro", None)
# due north of Maria, at 1.9, 2.1, 5.1, 9.9, 10.1, 12 and 15 km
DUE_NORTH = Place("São Paulo", "SP", None, None, lng="-46.6542596")
NORTH = {
    "01311000": "-23.546063",
    "01312000": "-23.544257",
    "01313000": "-23.517169",
    "01314000": "-23.473828",
    "01315000": "-23.472022",
    "01316000": "-23.454867",
    "01317000": "-23.427779",
}

AWESOMEAPI: dict[str, Answer] = {
    "01310200": awesome("01310200", PAULISTA),
    "04027000": awesome("04027000", CLEMENTINO),
    "01001000": awesome("01001000", SE),
    "69945000": awesome("69945000", ACRELANDIA),
    "69900000": awesome("69900000", RIO_BRANCO),
    "99999999": awesome_not_found("99999999"),
    "70150900": httpx2.Response(503),
    "40000000": httpx2.Response(400, json={"message": "CEP inválido"}),
    "70040010": timeout("AwesomeAPI"),
    "05407002": timeout("AwesomeAPI"),
    "20040002": awesome_not_found("20040002"),
    "30130010": awesome("30130010", BELO_HORIZONTE),
    **{cep: awesome(cep, DUE_NORTH._replace(lat=lat)) for cep, lat in NORTH.items()},
}
BRASILAPI: dict[str, Answer] = {
    "69900000": brasil("69900000", RIO_BRANCO),
    "99999999": httpx2.Response(404, json={"name": "CepPromiseError", "type": "service_error"}),
    "70150900": timeout("BrasilAPI"),
    "70040010": timeout("BrasilAPI"),
    "05407002": brasil(
        "05407002", Place("São Paulo", "SP", "Pinheiros", None, "-23.5475", "-46.63611")
    ),
    "20040002": brasil(
        "20040002", Place("Rio de Janeiro", "RJ", "Centro", None, "-22.9035", "-43.2096")
    ),
    "30130010": brasil("30130010", BELO_HORIZONTE._replace(lat="-19.9167", lng="-43.9345")),
}
