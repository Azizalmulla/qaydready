"""Router for XBRL submission-history entries (scoped per client file)."""
import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from services.xbrl_submissions import XbrlSubmissionsService

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/client-files",
    tags=["xbrl-submissions"],
)


class XbrlSubmissionCreate(BaseModel):
    filename: str
    fiscal_year_start: Optional[str] = None
    fiscal_year_end: Optional[str] = None
    readiness_score: int = 0
    # Full XBRL XML so the history row can be re-downloaded later without
    # re-running the generator. Optional for backwards compatibility.
    xml_content: Optional[str] = None


class XbrlSubmissionItem(BaseModel):
    id: int
    client_id: int
    filename: str
    fiscal_year_start: Optional[str] = None
    fiscal_year_end: Optional[str] = None
    readiness_score: int
    generated_at: Optional[str] = None


class XbrlSubmissionListResponse(BaseModel):
    items: List[XbrlSubmissionItem]


class XbrlSubmissionVersionResponse(BaseModel):
    """Next incremental version number for (client, fiscal_year_end)."""

    next_version: int


class XbrlSubmissionXmlResponse(BaseModel):
    id: int
    filename: str
    xml_content: str


@router.get(
    "/{client_id}/xbrl-submissions",
    response_model=XbrlSubmissionListResponse,
)
async def list_xbrl_submissions(
    client_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the XBRL submission history for a client file, newest first."""
    service = XbrlSubmissionsService(db)
    items = await service.list_for_client(
        user_id=str(current_user.id), client_id=client_id
    )
    return {"items": items}


@router.get(
    "/{client_id}/xbrl-submissions/next-version",
    response_model=XbrlSubmissionVersionResponse,
)
async def next_xbrl_submission_version(
    client_id: int,
    fiscal_year_end: Optional[str] = None,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the next incremental version number for a generated XBRL file.

    Version numbers are per (client_file, fiscal_year_end). Used by the
    frontend to build filenames like ``Entity_XBRL_2026-12-31_v3.xml``.
    """
    service = XbrlSubmissionsService(db)
    count = await service.count_for_client_by_fye(
        user_id=str(current_user.id),
        client_id=client_id,
        fiscal_year_end=fiscal_year_end,
    )
    return {"next_version": count + 1}


@router.get(
    "/{client_id}/xbrl-submissions/{submission_id}/xml",
    response_model=XbrlSubmissionXmlResponse,
)
async def get_xbrl_submission_xml(
    client_id: int,
    submission_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the stored XBRL XML for a single submission so the frontend
    can re-download the same file the user originally generated."""
    # client_id is part of the URL for scoping/consistency; ownership is
    # enforced via user_id at the row level inside the service.
    _ = client_id
    service = XbrlSubmissionsService(db)
    row = await service.get_xml(
        user_id=str(current_user.id), submission_id=submission_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Submission not found")
    return row


@router.post(
    "/{client_id}/xbrl-submissions",
    response_model=XbrlSubmissionItem,
)
async def create_xbrl_submission(
    client_id: int,
    data: XbrlSubmissionCreate,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Persist a new submission-history entry for a client file."""
    service = XbrlSubmissionsService(db)
    filename = (data.filename or "").strip()
    if not filename:
        raise HTTPException(status_code=400, detail="Filename is required")
    obj = await service.create(
        user_id=str(current_user.id),
        client_id=client_id,
        filename=filename,
        fiscal_year_start=data.fiscal_year_start,
        fiscal_year_end=data.fiscal_year_end,
        readiness_score=int(data.readiness_score or 0),
        xml_content=data.xml_content,
    )
    if obj is None:
        raise HTTPException(status_code=404, detail="Client file not found")
    return {
        "id": obj.id,
        "client_id": obj.client_id,
        "filename": obj.filename,
        "fiscal_year_start": obj.fiscal_year_start,
        "fiscal_year_end": obj.fiscal_year_end,
        "readiness_score": int(obj.readiness_score or 0),
        "generated_at": obj.generated_at.isoformat() if obj.generated_at else None,
    }


@router.delete(
    "/{client_id}/xbrl-submissions/{submission_id}",
    status_code=204,
)
async def delete_xbrl_submission(
    client_id: int,
    submission_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove a submission-history entry owned by the current user."""
    _ = client_id
    service = XbrlSubmissionsService(db)
    ok = await service.delete(
        user_id=str(current_user.id), submission_id=submission_id
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Submission not found")
    return None