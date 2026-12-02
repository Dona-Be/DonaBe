from fastapi import APIRouter, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import RedirectResponse

from src.api.authentication import CurrentUser, CurrentUserIfAny
from src.api.cookies import clear_session_cookies, start_pending_signup, start_session
from src.api.dependencies import GoogleClientDep, UserServiceDep
from src.api.frontend_paths import LOGIN_PATH
from src.api.rate_limits import IpKey, limit_login_failures, limit_signups
from src.core.config import settings
from src.domain.user_profile import GoogleProfile, UserProfile
from src.models.user import User
from src.schemas.profile import Profile
from src.schemas.user import Credentials, NewAccount, PublicUser
from src.services.users import UserService

router = APIRouter(prefix="/auth", tags=["auth"])


def redirect_with_session(user: User) -> RedirectResponse:
    response = RedirectResponse(settings.frontend_page())
    start_session(response, user)
    return response


def redirect_to_role_choice(profile: UserProfile) -> RedirectResponse:
    response = RedirectResponse(settings.frontend_page(LOGIN_PATH))
    start_pending_signup(response, profile)
    return response


def decide_login_destination(service: UserService, profile: GoogleProfile) -> Response:
    user = service.identify_on_login(profile)
    if user is None:
        return redirect_to_role_choice(profile)
    return redirect_with_session(user)


@router.get(
    "/login/google",
    status_code=status.HTTP_302_FOUND,
    response_class=RedirectResponse,
    summary="Start the Google login",
    description="Open in the browser, not via fetch: redirects to Google's consent screen.",
)
async def login_with_google(request: Request, google: GoogleClientDep) -> Response:
    callback_path = request.url_for("google_callback").path
    return await google.redirect_to_login(request, settings.frontend_page(callback_path))


@router.get(
    "/callback/google",
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    response_class=RedirectResponse,
    summary="Finish the Google login",
    description="Called by Google: sets the right cookie and goes back to the site. "
    "An account with a password is taken over only for Gmail or Workspace e-mails.",
)
async def google_callback(
    request: Request, google: GoogleClientDep, service: UserServiceDep
) -> Response:
    profile = await google.fetch_profile(request)
    # The database work is synchronous, so keep it off the event loop.
    return await run_in_threadpool(decide_login_destination, service, profile)


@router.get("/me", response_model=PublicUser, summary="Read the current user")
def read_current_user(user: CurrentUser) -> User:
    return user


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Log out from every device",
    description="Invalidates every session of the user and clears the cookies.",
)
def logout(response: Response, user: CurrentUserIfAny, service: UserServiceDep) -> None:
    if user is not None:
        service.logout(user)
    clear_session_cookies(response)


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=Profile,
    summary="Start a signup with e-mail and password",
    description="Starts a pending signup, like the Google login. Choose the role next.",
)
def register(
    data: NewAccount, service: UserServiceDep, response: Response, ip_key: IpKey
) -> UserProfile:
    # counted after the body is valid, so a malformed one costs nothing
    limit_signups(ip_key)
    profile = service.start_password_signup(data.name, data.email, data.password)
    start_pending_signup(response, profile)
    return profile


@router.post(
    "/login",
    response_model=Profile,
    summary="Log in with e-mail and password",
    description="Only accounts that already chose a role. Starts the session.",
)
def login(data: Credentials, service: UserServiceDep, response: Response, ip_key: IpKey) -> User:
    with limit_login_failures(data.email, ip_key):
        user = service.authenticate(data.email, data.password)
    start_session(response, user)
    return user
