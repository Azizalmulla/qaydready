import logging
from typing import Optional, Dict, Any, List

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from models.email_credentials import Email_credentials

logger = logging.getLogger(__name__)


# ------------------ Service Layer ------------------
class Email_credentialsService:
    """Service layer for Email_credentials operations"""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, data: Dict[str, Any]) -> Optional[Email_credentials]:
        """Create a new email_credentials"""
        try:
            obj = Email_credentials(**data)
            self.db.add(obj)
            await self.db.commit()
            await self.db.refresh(obj)
            logger.info(f"Created email_credentials with id: {obj.id}")
            return obj
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error creating email_credentials: {str(e)}")
            raise

    async def get_by_id(self, obj_id: int) -> Optional[Email_credentials]:
        """Get email_credentials by ID"""
        try:
            query = select(Email_credentials).where(Email_credentials.id == obj_id)
            result = await self.db.execute(query)
            return result.scalar_one_or_none()
        except Exception as e:
            logger.error(f"Error fetching email_credentials {obj_id}: {str(e)}")
            raise

    async def get_list(
        self, 
        skip: int = 0, 
        limit: int = 20, 
        query_dict: Optional[Dict[str, Any]] = None,
        sort: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get paginated list of email_credentialss"""
        try:
            query = select(Email_credentials)
            count_query = select(func.count(Email_credentials.id))
            
            if query_dict:
                for field, value in query_dict.items():
                    if hasattr(Email_credentials, field):
                        query = query.where(getattr(Email_credentials, field) == value)
                        count_query = count_query.where(getattr(Email_credentials, field) == value)
            
            count_result = await self.db.execute(count_query)
            total = count_result.scalar()

            if sort:
                if sort.startswith('-'):
                    field_name = sort[1:]
                    if hasattr(Email_credentials, field_name):
                        query = query.order_by(getattr(Email_credentials, field_name).desc())
                else:
                    if hasattr(Email_credentials, sort):
                        query = query.order_by(getattr(Email_credentials, sort))
            else:
                query = query.order_by(Email_credentials.id.desc())

            result = await self.db.execute(query.offset(skip).limit(limit))
            items = result.scalars().all()

            return {
                "items": items,
                "total": total,
                "skip": skip,
                "limit": limit,
            }
        except Exception as e:
            logger.error(f"Error fetching email_credentials list: {str(e)}")
            raise

    async def update(self, obj_id: int, update_data: Dict[str, Any]) -> Optional[Email_credentials]:
        """Update email_credentials"""
        try:
            obj = await self.get_by_id(obj_id)
            if not obj:
                logger.warning(f"Email_credentials {obj_id} not found for update")
                return None
            for key, value in update_data.items():
                if hasattr(obj, key):
                    setattr(obj, key, value)

            await self.db.commit()
            await self.db.refresh(obj)
            logger.info(f"Updated email_credentials {obj_id}")
            return obj
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error updating email_credentials {obj_id}: {str(e)}")
            raise

    async def delete(self, obj_id: int) -> bool:
        """Delete email_credentials"""
        try:
            obj = await self.get_by_id(obj_id)
            if not obj:
                logger.warning(f"Email_credentials {obj_id} not found for deletion")
                return False
            await self.db.delete(obj)
            await self.db.commit()
            logger.info(f"Deleted email_credentials {obj_id}")
            return True
        except Exception as e:
            await self.db.rollback()
            logger.error(f"Error deleting email_credentials {obj_id}: {str(e)}")
            raise

    async def get_by_field(self, field_name: str, field_value: Any) -> Optional[Email_credentials]:
        """Get email_credentials by any field"""
        try:
            if not hasattr(Email_credentials, field_name):
                raise ValueError(f"Field {field_name} does not exist on Email_credentials")
            result = await self.db.execute(
                select(Email_credentials).where(getattr(Email_credentials, field_name) == field_value)
            )
            return result.scalar_one_or_none()
        except Exception as e:
            logger.error(f"Error fetching email_credentials by {field_name}: {str(e)}")
            raise

    async def list_by_field(
        self, field_name: str, field_value: Any, skip: int = 0, limit: int = 20
    ) -> List[Email_credentials]:
        """Get list of email_credentialss filtered by field"""
        try:
            if not hasattr(Email_credentials, field_name):
                raise ValueError(f"Field {field_name} does not exist on Email_credentials")
            result = await self.db.execute(
                select(Email_credentials)
                .where(getattr(Email_credentials, field_name) == field_value)
                .offset(skip)
                .limit(limit)
                .order_by(Email_credentials.id.desc())
            )
            return result.scalars().all()
        except Exception as e:
            logger.error(f"Error fetching email_credentialss by {field_name}: {str(e)}")
            raise