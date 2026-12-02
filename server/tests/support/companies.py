from typing import Any, NamedTuple

import httpx2

from tests.support.contacts import CONTACT
from tests.support.external import Answer

AACD_NAME = "ASSOCIACAO DE ASSISTENCIA A CRIANCA DEFICIENTE"
AMIGOS_NAME = "ASSOCIACAO AMIGOS DOS ANIMAIS"


class Office(NamedTuple):
    name: str = AACD_NAME
    alias: str | None = "Aacd Ibirapuera"
    nature: tuple[int | str, str] = (3999, "Associação Privada")
    status: str = "Ativa"
    activity: tuple[int, str] = (8630501, "Atividade médica ambulatorial")
    zip_code: str = "04027000"
    details: str | None = None


AACD_OFFICE = Office()


def office(tax_id: str, data: Office = AACD_OFFICE) -> dict[str, Any]:
    # the AACD answer of the real CNPJá, with the personal data the app drops
    nature_id, nature_text = data.nature
    activity_id, activity_text = data.activity
    return {
        "taxId": tax_id,
        "alias": data.alias,
        "company": {
            "name": data.name,
            "nature": {"id": nature_id, "text": nature_text},
            "members": [{"person": {"name": "Pessoa Física"}, "role": {"text": "Diretor"}}],
        },
        "status": {"id": 2, "text": data.status},
        "address": {
            "street": "Avenida Prof Ascendino Reis",
            "number": "724",
            "district": "VL Clementino",
            "city": "São Paulo",
            "state": "SP",
            "details": data.details,
            "zip": data.zip_code,
        },
        "mainActivity": {"id": activity_id, "text": activity_text},
        "phones": [{"area": "11", "number": "50000000"}],
        "emails": [{"address": "contato@exemplo.org"}],
    }


# what the API answers for the AACD office, as a preview and once registered
AACD_PREVIEW = {
    "type": "association",
    "cnpj": "60979457000111",
    "legal_name": AACD_NAME,
    "trade_name": "Aacd Ibirapuera",
    "street": "Avenida Prof Ascendino Reis",
    "number": "724",
    "complement": None,
    "neighborhood": "VL Clementino",
    "city": "São Paulo",
    "state": "SP",
    "postal_code": "04027000",
    "verdict": "nonprofit",
    "reasons": [
        "OK - Situação cadastral: Ativa",
        "OK - Natureza jurídica: 3999 - Associação Privada",
        "NÃO - Atividade principal: 8630501 - Atividade médica ambulatorial",
    ],
}
BLANK = ["description", "website", "instagram", "facebook", "twitter"]
AACD_REGISTERED = {**AACD_PREVIEW, "causes": [], **dict.fromkeys(BLANK), **CONTACT}
HOSPITAL = (8610101, "Atividades de atendimento hospitalar, exceto pronto-socorro")
ASSISTANCE = (8800600, "Serviços de assistência social sem alojamento")
NOT_FOUND = {"code": 404, "message": "tax id not registered at revenue service"}
RATE_LIMITED = {"code": 429, "message": "rate limit exceeded"}
FOUNDATION = (3069, "Fundação Privada")
PRESCHOOL = (8512100, "Educação infantil - pré-escola")
# the sixteen of B06-09, in order
SIXTEEN_CNPJS = [
    "40000001000150",
    "40000002000103",
    "40000003000140",
    "40000004000194",
    "40000005000139",
    "40000006000183",
    "40000007000128",
    "40000008000172",
    "40000009000117",
    "40000010000141",
    "40000011000196",
    "40000012000130",
    "40000013000185",
    "40000014000120",
    "40000015000174",
    "40000016000119",
]


def office_at(name: str, zip_code: str, **changes: Any) -> Office:
    # the zip code of each J06 institution sets how far it is from Maria
    return AACD_OFFICE._replace(**{"alias": None, **changes}, name=name, zip_code=zip_code)


NAMED_OFFICES = {
    "30000001000105": office_at("Instituto Saúde Já", "01311000"),
    "30000002000141": office_at("Abrigo Amigo", "01312000", alias="Casa São José"),
    "30000003000196": office_at(
        "Fundação Creche Sol", "01313000", nature=FOUNDATION, activity=PRESCHOOL
    ),
    "30000004000130": office_at("Lar 100% Idosos", "01314000", activity=ASSISTANCE),
    "30000005000185": office_at("Saúde Distante", "01315000", activity=ASSISTANCE),
}
SIXTEEN_OFFICES = {
    cnpj: office_at(
        f"Instituição {number:02d}", "01317000" if cnpj == SIXTEEN_CNPJS[-1] else "01316000"
    )
    for number, cnpj in enumerate(SIXTEEN_CNPJS, start=1)
}
# each tax id answers like the AACD, except in the fields it changes
OFFICES = {
    "60979457000111": AACD_OFFICE,
    "11222333000181": AACD_OFFICE._replace(activity=ASSISTANCE),
    "12345678000195": AACD_OFFICE,
    "22333444000181": AACD_OFFICE._replace(status="Baixada"),
    "33444555000181": AACD_OFFICE._replace(nature=(2062, "Sociedade Empresária Limitada")),
    "66777888000181": AACD_OFFICE._replace(zip_code="", alias="", details=""),
    "00000000E08G12": AACD_OFFICE._replace(
        nature=("3069", "Fundação Privada"), status="ATIVA ", activity=HOSPITAL
    ),
    "60701190000104": AACD_OFFICE._replace(
        nature=(3220, "Organização Religiosa"), activity=(111301, "Cultivo de arroz")
    ),
    "77888999000181": AACD_OFFICE,
    "20000001000143": AACD_OFFICE._replace(name=AMIGOS_NAME, alias=None, activity=ASSISTANCE),
    **NAMED_OFFICES,
    **SIXTEEN_OFFICES,
}
CNPJA: dict[str, Answer] = {
    **{tax_id: httpx2.Response(200, json=office(tax_id, data)) for tax_id, data in OFFICES.items()},
    "00360305000104": httpx2.Response(404, json=NOT_FOUND),
    "44555666000181": httpx2.Response(503),
    "55666777000181": httpx2.Response(429, json=RATE_LIMITED),
}
