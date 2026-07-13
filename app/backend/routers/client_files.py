"""Client Files router: accountant-owned per-client buckets for invoices."""
import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from services.client_files import ClientFilesService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/client-files", tags=["client-files"])


class ClientFileCreate(BaseModel):
    name: str
    notes: Optional[str] = None
    firm_id: Optional[int] = None


class ClientFileUpdate(BaseModel):
    name: Optional[str] = None
    notes: Optional[str] = None


class ClientFileWithStats(BaseModel):
    id: int
    user_id: str
    firm_id: Optional[int] = None
    name: str
    notes: Optional[str] = None
    sort_order: int = 0
    is_complete: bool = False
    created_at: Optional[str] = None
    invoice_count: int
    debit_total: float
    credit_total: float
    net_total: float


class ClientFileListResponse(BaseModel):
    items: List[ClientFileWithStats]


class MoveInvoiceRequest(BaseModel):
    client_id: Optional[int] = None  # None -> unassign


class ReorderRequest(BaseModel):
    ordered_ids: List[int]


class CompleteRequest(BaseModel):
    is_complete: bool


@router.get("", response_model=ClientFileListResponse)
async def list_client_files(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ClientFilesService(db)
    items = await service.list_with_stats(user_id=str(current_user.id))
    return {"items": items}


@router.post("", response_model=ClientFileWithStats)
async def create_client_file(
    data: ClientFileCreate,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ClientFilesService(db)
    name = (data.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Client name is required")
    obj = await service.create(
        {"name": name, "notes": data.notes, "firm_id": data.firm_id},
        user_id=str(current_user.id),
    )
    return {
        "id": obj.id,
        "user_id": obj.user_id,
        "firm_id": obj.firm_id,
        "name": obj.name,
        "notes": obj.notes,
        "sort_order": int(obj.sort_order or 0),
        "is_complete": bool(obj.is_complete),
        "created_at": obj.created_at.isoformat() if obj.created_at else None,
        "invoice_count": 0,
        "debit_total": 0.0,
        "credit_total": 0.0,
        "net_total": 0.0,
    }


@router.post("/reorder")
async def reorder_client_files(
    data: ReorderRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Persist a new ordering for the current user's client file cards."""
    service = ClientFilesService(db)
    await service.reorder(
        user_id=str(current_user.id),
        ordered_ids=list(data.ordered_ids or []),
    )
    return {"success": True}


@router.get("/{client_id}", response_model=ClientFileWithStats)
async def get_client_file(
    client_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ClientFilesService(db)
    items = await service.list_with_stats(user_id=str(current_user.id))
    match = next((i for i in items if i["id"] == client_id), None)
    if not match:
        raise HTTPException(status_code=404, detail="Client file not found")
    return match


@router.patch("/{client_id}", response_model=ClientFileWithStats)
async def update_client_file(
    client_id: int,
    data: ClientFileUpdate,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ClientFilesService(db)
    obj = await service.update(
        client_id, str(current_user.id),
        data.model_dump(exclude_none=True),
    )
    if not obj:
        raise HTTPException(status_code=404, detail="Client file not found")
    items = await service.list_with_stats(user_id=str(current_user.id))
    match = next((i for i in items if i["id"] == client_id), None)
    return match or {
        "id": obj.id, "user_id": obj.user_id, "firm_id": obj.firm_id,
        "name": obj.name, "notes": obj.notes,
        "sort_order": int(obj.sort_order or 0),
        "is_complete": bool(obj.is_complete),
        "created_at": obj.created_at.isoformat() if obj.created_at else None,
        "invoice_count": 0, "debit_total": 0.0, "credit_total": 0.0, "net_total": 0.0,
    }


@router.patch("/{client_id}/complete", response_model=ClientFileWithStats)
async def set_client_file_complete(
    client_id: int,
    data: CompleteRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Toggle the is_complete flag on a client file."""
    service = ClientFilesService(db)
    obj = await service.set_complete(
        client_id=client_id,
        user_id=str(current_user.id),
        is_complete=data.is_complete,
    )
    if not obj:
        raise HTTPException(status_code=404, detail="Client file not found")
    items = await service.list_with_stats(user_id=str(current_user.id))
    match = next((i for i in items if i["id"] == client_id), None)
    return match or {
        "id": obj.id, "user_id": obj.user_id, "firm_id": obj.firm_id,
        "name": obj.name, "notes": obj.notes,
        "sort_order": int(obj.sort_order or 0),
        "is_complete": bool(obj.is_complete),
        "created_at": obj.created_at.isoformat() if obj.created_at else None,
        "invoice_count": 0, "debit_total": 0.0, "credit_total": 0.0, "net_total": 0.0,
    }


@router.delete("/{client_id}")
async def delete_client_file(
    client_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ClientFilesService(db)
    ok = await service.delete(client_id, str(current_user.id))
    if not ok:
        raise HTTPException(status_code=404, detail="Client file not found")
    return {"success": True}


@router.patch("/invoices/{invoice_id}/move")
async def move_invoice_to_client(
    invoice_id: int,
    data: MoveInvoiceRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Reassign an invoice to a different client (or unassign with null)."""
    service = ClientFilesService(db)
    ok = await service.move_invoice(
        invoice_id=invoice_id,
        user_id=str(current_user.id),
        new_client_id=data.client_id,
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Invoice or target client not found")
    return {"success": True, "invoice_id": invoice_id, "client_id": data.client_id}