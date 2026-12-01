from fastapi import APIRouter

from src.api.routes import (
    auth,
    contacts,
    health,
    institutions,
    intents,
    needs,
    notifications,
    profiles,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(profiles.router)
api_router.include_router(notifications.router)
api_router.include_router(institutions.router)
api_router.include_router(needs.router)
api_router.include_router(intents.router)
api_router.include_router(contacts.router)
