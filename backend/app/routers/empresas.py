"""Endpoints de Empresa: solo consulta por usuario (se necesita al publicar una oferta)."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.dependencies import get_current_user
from app.schemas.empresa import EmpresaResponse
from app.services.empresa_service import EmpresaService

router = APIRouter(prefix="/empresas", tags=["Empresas"])


@router.get("/usuario/{id_usuario}", response_model=EmpresaResponse)
def get_empresa_por_usuario(id_usuario: int, db: Session = Depends(get_db), _usuario=Depends(get_current_user)):
    return EmpresaService(db).get_by_usuario(id_usuario)
