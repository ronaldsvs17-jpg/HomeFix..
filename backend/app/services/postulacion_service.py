"""
Servicio de logica de negocio para ofertas (PostulacionTurno) y postulaciones
(Postulados). Version simplificada: publicar, listar y postularse.
"""
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.repositories.postulacion_repository import PostulacionRepository
from app.models.postulacion_turno import EstadoPostulacion
from app.schemas.postulacion_turno import PostulacionTurnoCreate


class PostulacionService:
    def __init__(self, db: Session):
        self.repo = PostulacionRepository(db)

    def get_turno(self, id_postulacion_turno: int):
        turno = self.repo.get_turno_by_id(id_postulacion_turno)
        if not turno:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Turno no encontrado")
        return turno

    def list_turnos(self, skip: int = 0, limit: int = 100):
        return self.repo.list_turnos(skip, limit)

    def create_turno(self, data: PostulacionTurnoCreate, id_usuario: int):
        return self.repo.create_turno(data, id_usuario)

    def postularse(self, id_postulacion_turno: int, id_usuario: int):
        turno = self.get_turno(id_postulacion_turno)
        if turno.estado_postulacion != EstadoPostulacion.PENDIENTE:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Esta oferta ya no esta disponible")
        if self.repo.get_postulado(id_postulacion_turno, id_usuario):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ya postulaste a esta oferta")
        return self.repo.create_postulado(id_postulacion_turno, id_usuario)

    def list_postulados_por_usuario(self, id_usuario: int):
        return self.repo.list_postulados_por_usuario(id_usuario)

    def list_postulaciones_recibidas_por_empleador(self, id_usuario: int):
        return self.repo.list_postulaciones_recibidas_por_empleador(id_usuario)
