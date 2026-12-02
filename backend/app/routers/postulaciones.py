"""Ofertas de trabajo (turnos) y postulaciones.

- EMPLEADOR (CONTRATISTA): publica ofertas y ve la lista.
- EMPLEADO: ve las ofertas disponibles y se postula.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.dependencies import get_current_user
from app.models.usuario import RolUsuario
from app.schemas.postulacion_turno import PostulacionTurnoCreate, PostulacionTurnoResponse
from app.schemas.postulados import PostuladosCreate, PostuladosResponse
from app.schemas.postulaciones_recibidas import PostulacionRecibidaResponse
from app.services.postulacion_service import PostulacionService

router = APIRouter(prefix="/postulaciones", tags=["Postulaciones"])


def _exigir_rol(usuario, rol: RolUsuario, mensaje: str):
    if usuario.rol_usuario != rol:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=mensaje)


@router.post("/turnos", response_model=PostulacionTurnoResponse, status_code=201)
def create_turno(data: PostulacionTurnoCreate, db: Session = Depends(get_db), usuario=Depends(get_current_user)):
    _exigir_rol(usuario, RolUsuario.CONTRATISTA, "Solo los empleadores pueden publicar ofertas")
    return PostulacionService(db).create_turno(data, usuario.id_usuario)


@router.get("/turnos", response_model=list[PostulacionTurnoResponse])
def list_turnos(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), _usuario=Depends(get_current_user)):
    return PostulacionService(db).list_turnos(skip, limit)


@router.post("/postularse", response_model=PostuladosResponse, status_code=201)
def postularse(data: PostuladosCreate, db: Session = Depends(get_db), usuario=Depends(get_current_user)):
    _exigir_rol(usuario, RolUsuario.EMPLEADO, "Solo los empleados pueden postularse")
    return PostulacionService(db).postularse(data.id_postulacion_turno, usuario.id_usuario)


@router.get("/mis-postulaciones", response_model=list[PostuladosResponse])
def mis_postulaciones(db: Session = Depends(get_db), usuario=Depends(get_current_user)):
    _exigir_rol(usuario, RolUsuario.EMPLEADO, "Solo los empleados tienen postulaciones")
    return PostulacionService(db).list_postulados_por_usuario(usuario.id_usuario)


@router.get("/recibidas", response_model=list[PostulacionRecibidaResponse])
def postulaciones_recibidas(db: Session = Depends(get_db), usuario=Depends(get_current_user)):
    _exigir_rol(usuario, RolUsuario.CONTRATISTA, "Solo los empleadores pueden consultar sus postulaciones recibidas")
    return PostulacionService(db).list_postulaciones_recibidas_por_empleador(usuario.id_usuario)
