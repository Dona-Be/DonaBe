from dataclasses import dataclass


@dataclass(frozen=True)
class UserProfile:
    email: str
    name: str
    picture_url: str | None
    hashed_password: str | None = None


@dataclass(frozen=True)
class GoogleProfile(UserProfile):
    hosted_domain: str | None = None
