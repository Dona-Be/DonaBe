from typing import Any

from src.domain.cep import normalize_cep
from src.domain.enums import Cause, Role
from src.domain.exceptions import FieldNotInProfileError
from src.domain.phone import validate_cellphone_or_landline
from src.domain.user_profile import UserProfile
from src.models.user import User
from src.repositories.users import UserRepository
from src.services.locations import LocationService
from src.services.users import UserService


class ProfileService:
    def __init__(
        self, users: UserService, repository: UserRepository, locations: LocationService
    ) -> None:
        self._users = users
        self._repository = repository
        self._locations = locations

    def create_donor(
        self,
        profile: UserProfile,
        postal_code: str,
        preferred_causes: list[Cause],
        phone: str | None,
    ) -> User:
        # Cheap checks first, so a refused signup never spends a CEP lookup
        self._users.ensure_new_email(profile.email)
        if phone:
            validate_cellphone_or_landline(phone)
        return self._users.sign_up(
            profile,
            Role.DONOR,
            postal_code=postal_code,
            location=self._locations.point_of(postal_code),
            preferred_causes=preferred_causes,
            phone=phone,
        )

    def update(self, user: User, changes: dict[str, Any]) -> None:
        for field, value in changes.items():
            if not hasattr(user, field):
                raise FieldNotInProfileError(field)
            if field == "postal_code" and normalize_cep(value) != user.postal_code:
                user.location = self._locations.point_of(value)
            setattr(user, field, value)
        self._repository.save(user)
