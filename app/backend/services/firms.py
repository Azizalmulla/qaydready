import logging
from typing import Optional, Dict, Any, List

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from models.firms import Firms

logger = logging.getLogger(__name__)


# ------------------ Service Layer ------------------
class FirmsService:
    """Service layer for Firms operations"""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, data: Dict[str, Any]) -> Optional[Firms]:
        """Create a new firms"""
        try:
            obj = Firms(**data)
            self.db.add(obj)
            await self.db.commit()
            await self.db.refresh(obj)
            logger.info(f"Created firms with id: {obj.id}")
            return obj
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error creating firms: {str(e)}")
            raise

    async def get_by_id(self, obj_id: int) -> Optional[Firms]:
        """Get firms by ID"""
        try:
            query = select(Firms).where(Firms.id == obj_id)
            result = await self.db.execute(query)
            return result.scalar_one_or_none()
        except Exception as e:
            logger.error(f"Error fetching firms {obj_id}: {str(e)}")
            raise

    async def get_list(
        self, 
        skip: int = 0, 
        limit: int = 20, 
        query_dict: Optional[Dict[str, Any]] = None,
        sort: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get paginated list of firmss"""
        try:
            query = select(Firms)
            count_query = select(func.count(Firms.id))
            
            if query_dict:
                for field, value in query_dict.items():
                    if hasattr(Firms, field):
                        query = query.where(getattr(Firms, field) == value)
                        count_query = count_query.where(getattr(Firms, field) == value)
            
            count_result = await self.db.execute(count_query)
            total = count_result.scalar()

            if sort:
                if sort.startswith('-'):
                    field_name = sort[1:]
                    if hasattr(Firms, field_name):
                        query = query.order_by(getattr(Firms, field_name).desc())
                else:
                    if hasattr(Firms, sort):
                        query = query.order_by(getattr(Firms, sort))
            else:
                query = query.order_by(Firms.id.desc())

            result = await self.db.execute(query.offset(skip).limit(limit))
            items = result.scalars().all()

            return {
                "items": items,
                "total": total,
                "skip": skip,
                "limit": limit,
            }
        except Exception as e:
            logger.error(f"Error fetching firms list: {str(e)}")
            raise

    async def update(self, obj_id: int, update_data: Dict[str, Any]) -> Optional[Firms]:
        """Update firms"""
        try:
            obj = await self.get_by_id(obj_id)
            if not obj:
                logger.warning(f"Firms {obj_id} not found for update")
                return None
            for key, value in update_data.items():
                if hasattr(obj, key):
                    setattr(obj, key, value)

            await self.db.commit()
            await self.db.refresh(obj)
            logger.info(f"Updated firms {obj_id}")
            return obj
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error updating firms {obj_id}: {str(e)}")
            raise

    async def delete(self, obj_id: int) -> bool:
        """Delete firms"""
        try:
            obj = await self.get_by_id(obj_id)
            if not obj:
                logger.warning(f"Firms {obj_id} not found for deletion")
                return False
            await self.db.delete(obj)
            await self.db.commit()
            logger.info(f"Deleted firms {obj_id}")
            return True
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error deleting firms {obj_id}: {str(e)}")
            raise

    async def get_by_field(self, field_name: str, field_value: Any) -> Optional[Firms]:
        """Get firms by any field"""
        try:
            if not hasattr(Firms, field_name):
                raise ValueError(f"Field {field_name} does not exist on Firms")
            result = await self.db.execute(
                select(Firms).where(getattr(Firms, field_name) == field_value)
            )
            return result.scalar_one_or_none()
        except Exception as e:
            logger.error(f"Error fetching firms by {field_name}: {str(e)}")
            raise

    async def list_by_field(
        self, field_name: str, field_value: Any, skip: int = 0, limit: int = 20
    ) -> List[Firms]:
        """Get list of firmss filtered by field"""
        try:
            if not hasattr(Firms, field_name):
                raise ValueError(f"Field {field_name} does not exist on Firms")
            result = await self.db.execute(
                select(Firms)
                .where(getattr(Firms, field_name) == field_value)
                .offset(skip)
                .limit(limit)
                .order_by(Firms.id.desc())
            )
            return result.scalars().all()
        except Exception as e:
            logger.error(f"Error fetching firmss by {field_name}: {str(e)}")
            raise