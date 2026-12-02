from src.auth.passwords import DUMMY_HASH, hash_password, verify_password
from src.domain.enums import Role
from src.domain.exceptions import (
    GoogleLoginRejectedError,
    InvalidCredentialsError,
    UserAlreadyExistsError,
)
from src.domain.user_profile import GoogleProfile, UserProfile
from src.models.user import Donor, Manager, User
from src.repositories.users import UserRepository

USER_CLASS_BY_ROLE: dict[Role, type[User]] = {Role.DONOR: Donor, Role.MANAGER: Manager}
GMAIL_SUFFIX = "@gmail.com"


class UserService:
    def __init__(self, repository: UserRepository) -> None:
        self._repository = repository

    def identify_on_login(self, profile: GoogleProfile) -> User | None:
        user = self._repository.find_by_email(profile.email)
        if user is not None and user.hashed_password is not None:
            self._take_over_password_account(user, profile)
        return user

    def identify_session(self, user_id: int, session_version: int) -> User | None:
        user = self._repository.find_by_id(user_id)
        if user is None or user.session_version != session_version:
            return None
        return user

    def ensure_new_email(self, email: str) -> None:
        if self._repository.find_by_email(email) is not None:
            raise UserAlreadyExistsError(email)

    def sign_up(self, profile: UserProfile, role: Role, **details: object) -> User:
        self.ensure_new_email(profile.email)
        user = USER_CLASS_BY_ROLE[role].from_profile(profile, **details)
        self._repository.save(user)
        return user

    def start_password_signup(self, name: str, email: str, password: str) -> UserProfile:
        # the row waits for the role, so the pending signup keeps the hash
        self.ensure_new_email(email)
        return UserProfile(
            email=email, name=name, picture_url=None, hashed_password=hash_password(password)
        )

    def authenticate(self, email: str, password: str) -> User:
        user = self._repository.find_by_email(email)
        if user is None or user.hashed_password is None:
            # argon2 anyway, so a quick answer does not reveal the account
            verify_password(password, DUMMY_HASH)
            raise InvalidCredentialsError()
        if not verify_password(password, user.hashed_password):
            raise InvalidCredentialsError()
        return user

    def logout(self, user: User) -> None:
        user.end_sessions()
        self._repository.save(user)

    def _take_over_password_account(self, user: User, profile: GoogleProfile) -> None:
        # Google vouches for the current owner only on Gmail and Workspace
        if not (profile.hosted_domain or profile.email.endswith(GMAIL_SUFFIX)):
            raise GoogleLoginRejectedError()
        # whoever set the password may not own the address, so it goes
        user.forget_password()
        self._repository.save(user)
