"""Router for persisted XBRL Entity Information (per client file)."""
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from services.xbrl_entity_info import XbrlEntityInfoService

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/client-files",
    tags=["xbrl-entity-info"],
)


class XbrlEntityInfoBody(BaseModel):
    reporting_entity_name: Optional[str] = ""
    commercial_registration_number: Optional[str] = ""
    fiscal_year_start_date: Optional[str] = ""
    fiscal_year_end_date: Optional[str] = ""
    audit_firm_name: Optional[str] = ""
    auditor_name: Optional[str] = ""


class XbrlEntityInfoResponse(BaseModel):
    id: int
    client_id: int
    reporting_entity_name: str = ""
    commercial_registration_number: str = ""
    fiscal_year_start_date: str = ""
    fiscal_year_end_date: str = ""
    audit_firm_name: str = ""
    auditor_name: str = ""
    updated_at: Optional[str] = None


@router.get(
    "/{client_id}/xbrl-entity-info",
    response_model=Optional[XbrlEntityInfoResponse],
)
async def get_xbrl_entity_info(
    client_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the persisted Entity Information for a client file, or null
    when nothing has been saved yet."""
    service = XbrlEntityInfoService(db)
    row = await service.get_for_client(
        user_id=str(current_user.id), client_id=client_id
    )
    return row


@router.put(
    "/{client_id}/xbrl-entity-info",
    response_model=XbrlEntityInfoResponse,
)
async def upsert_xbrl_entity_info(
    client_id: int,
    body: XbrlEntityInfoBody,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Insert or update the Entity Information row for a client file."""
    service = XbrlEntityInfoService(db)
    row = await service.upsert_for_client(
        user_id=str(current_user.id),
        client_id=client_id,
        data=body.model_dump(),
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Client file not found")
    return row