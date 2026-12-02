import logging

from fastapi import FastAPI, Request, status
from fastapi.exception_handlers import http_exception_handler, request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.api.frontend_paths import LOGIN_FAILED_PATH
from src.auth.google import GoogleLoginError
from src.connectors.exceptions import ExternalServiceError
from src.core.config import settings
from src.core.logs import describe_cause, one_line
from src.domain.exceptions import (
    ActiveIntentAlreadyExistsError,
    CepNotFoundError,
    CepWithoutCoordinatesError,
    CnpjNotFoundError,
    DomainError,
    DonorWithoutLocationError,
    FieldNotInProfileError,
    InactiveCnpjError,
    IncompleteAddressError,
    InstitutionAlreadyExistsError,
    InstitutionNotFoundError,
    IntentNotFoundError,
    InvalidCepError,
    InvalidCnpjError,
    InvalidPhoneError,
    InvalidSearchStrategyError,
    InvalidTransitionError,
    NeedNotEditableError,
    NeedNotFoundError,
    NeedNotOpenError,
    NeedNotOpenForIntentError,
    NotificationNotFoundError,
    NotInstitutionManagerError,
    NotIntentManagerError,
    NotNeedManagerError,
    UnsupportedLegalNatureError,
    UserAlreadyExistsError,
)

logger = logging.getLogger(__name__)

RETRY_AFTER_SECONDS = "60"
INVALID_VALUES_MESSAGE = "Os dados enviados contêm valores inválidos."
TRANSLATED_DETAILS: dict[str, str] = {
    "Not Found": "Recurso não encontrado.",
    "Method Not Allowed": "Método não permitido.",
}

HTTP_STATUS_BY_ERROR: dict[type[Exception], int] = {
    DomainError: status.HTTP_400_BAD_REQUEST,
    NotIntentManagerError: status.HTTP_403_FORBIDDEN,
    NotInstitutionManagerError: status.HTTP_403_FORBIDDEN,
    NotNeedManagerError: status.HTTP_403_FORBIDDEN,
    UserAlreadyExistsError: status.HTTP_409_CONFLICT,
    InvalidTransitionError: status.HTTP_409_CONFLICT,
    NeedNotOpenError: status.HTTP_409_CONFLICT,
    NeedNotEditableError: status.HTTP_409_CONFLICT,
    ActiveIntentAlreadyExistsError: status.HTTP_409_CONFLICT,
    InstitutionAlreadyExistsError: status.HTTP_409_CONFLICT,
    InvalidCnpjError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    UnsupportedLegalNatureError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    InvalidCepError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    InvalidPhoneError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    CepWithoutCoordinatesError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    FieldNotInProfileError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    InactiveCnpjError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    IncompleteAddressError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    InvalidSearchStrategyError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    DonorWithoutLocationError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    NeedNotOpenForIntentError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    CnpjNotFoundError: status.HTTP_404_NOT_FOUND,
    CepNotFoundError: status.HTTP_404_NOT_FOUND,
    NotificationNotFoundError: status.HTTP_404_NOT_FOUND,
    InstitutionNotFoundError: status.HTTP_404_NOT_FOUND,
    NeedNotFoundError: status.HTTP_404_NOT_FOUND,
    IntentNotFoundError: status.HTTP_404_NOT_FOUND,
    ExternalServiceError: status.HTTP_503_SERVICE_UNAVAILABLE,
}


def status_for(error: Exception) -> int:
    for error_type in type(error).__mro__:
        if error_type in HTTP_STATUS_BY_ERROR:
            return HTTP_STATUS_BY_ERROR[error_type]
    return status.HTTP_500_INTERNAL_SERVER_ERROR


def log_external_failure(error: ExternalServiceError) -> None:
    message = one_line(error.log_message)
    if error.__cause__ is None:
        logger.warning("%s", message)
    else:
        logger.warning("%s: %s", message, describe_cause(error))


def respond_with_error(request: Request, error: Exception) -> JSONResponse:
    if isinstance(error, ExternalServiceError):
        log_external_failure(error)
    status_code = status_for(error)
    headers = {}
    if status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        headers["Retry-After"] = RETRY_AFTER_SECONDS
    return JSONResponse(status_code=status_code, content={"detail": str(error)}, headers=headers)


def redirect_to_login_with_error(request: Request, error: Exception) -> RedirectResponse:
    logger.warning("Google login failed: %s", describe_cause(error))
    return RedirectResponse(settings.frontend_page(LOGIN_FAILED_PATH))


async def respond_to_invalid_request(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    try:
        return await request_validation_exception_handler(request, error)
    except ValueError:
        # The echoed input cannot be rendered: a lone surrogate or a NaN.
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={"detail": INVALID_VALUES_MESSAGE},
        )


async def translate_default_detail(request: Request, error: StarletteHTTPException) -> Response:
    detail = TRANSLATED_DETAILS.get(error.detail) if isinstance(error.detail, str) else None
    if detail is not None:
        error = StarletteHTTPException(error.status_code, detail, error.headers)
    return await http_exception_handler(request, error)


def register_error_handlers(app: FastAPI) -> None:
    for error_type in HTTP_STATUS_BY_ERROR:
        app.add_exception_handler(error_type, respond_with_error)
    app.add_exception_handler(GoogleLoginError, redirect_to_login_with_error)
    app.add_exception_handler(RequestValidationError, respond_to_invalid_request)
    app.add_exception_handler(StarletteHTTPException, translate_default_detail)
