from collections import deque
from typing import Any

from fastapi.responses import RedirectResponse
from starlette.requests import Request


class FakeGoogle:
    def __init__(self) -> None:
        self._answers: deque[dict[str, Any] | Exception] = deque()

    def answer_next(
        self, email: str, name: str, *, verified: bool = True, hosted_domain: str | None = None
    ) -> None:
        userinfo = {"email": email, "email_verified": verified, "name": name, "picture": None}
        if hosted_domain is not None:
            userinfo["hd"] = hosted_domain
        self._answers.append({"access_token": "google-token", "userinfo": userinfo})

    def fail_next(self, error: Exception) -> None:
        self._answers.append(error)

    async def authorize_access_token(self, request: Request) -> dict[str, Any]:
        if not self._answers:
            raise AssertionError("no Google answer declared")
        answer = self._answers.popleft()
        if isinstance(answer, Exception):
            raise answer
        return answer

    async def authorize_redirect(self, request: Request, callback_url: str) -> RedirectResponse:
        # Authlib answers 302, like the real Google client
        return RedirectResponse(f"https://accounts.google.com/?redirect_uri={callback_url}", 302)
