import httpx2

from src.api.dependencies import get_http_client


def test_every_request_shares_one_http_client() -> None:
    assert isinstance(get_http_client(), httpx2.Client)
    assert get_http_client() is get_http_client()
