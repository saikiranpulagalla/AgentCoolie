"""
Notifications routes.
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from app.services import supabase_service, firebase_service
from app.services.supabase_service import is_connectivity_error
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def get_current_user(authorization: str = Header(None)) -> str:
    """Extract user ID from Firebase token in Authorization header."""
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    
    try:
        parts = authorization.split(" ")
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise ValueError("Invalid authorization header format")
        token = parts[1]
        
        decoded = firebase_service.verify_id_token(token)
        user_id = decoded.get("uid")
        if not user_id:
            raise ValueError("Invalid token: missing uid")
        return user_id
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.get("")
async def get_notifications(
    user_id: str = Depends(get_current_user),
    unread_only: bool = False,
) -> list[dict]:
    """
    Get notifications for current user.
    """
    try:
        notifications = await supabase_service.get_notifications(user_id, unread_only)
        return notifications
    except Exception as e:
        logger.error(f"Failed to fetch notifications: {e}")
        if is_connectivity_error(e):
            raise HTTPException(
                status_code=503,
                detail="Could not reach Supabase. Check internet/DNS and SUPABASE_URL in .env.",
            )
        raise HTTPException(status_code=500, detail="Failed to fetch notifications")


@router.delete("")
async def clear_notifications(user_id: str = Depends(get_current_user)) -> dict:
    try:
        deleted = await supabase_service.delete_notifications(user_id)
        return {"status": "success", "deleted": deleted}
    except Exception as e:
        logger.error(f"Failed to clear notifications: {e}")
        if is_connectivity_error(e):
            raise HTTPException(status_code=503, detail="Could not reach Supabase.")
        raise HTTPException(status_code=500, detail="Failed to clear notifications")
