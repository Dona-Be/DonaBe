from typing import Any

PHONE = "11987654321"
# what a manager must type, since the CNPJ data carries no contact
CONTACT = {"phone": PHONE, "contact_email": "contato@example.com"}


def registration(cnpj: str, **fields: Any) -> dict[str, Any]:
    return {"cnpj": cnpj, **CONTACT, **fields}
