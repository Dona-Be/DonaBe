from pydantic import BaseModel


class PublicContact(BaseModel):
    recipient_name: str
    phone: str | None
    message: str
