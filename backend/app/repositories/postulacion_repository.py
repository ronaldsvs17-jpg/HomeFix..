"""Repositorio: acceso a datos de PostulacionTurno y Postulados."""
from sqlalchemy.orm import Session

from app.models.postulacion_turno import PostulacionTurno, EstadoPostulacion
from app.models.postulados import Postulados
from app.models.usuario import Usuario
from app.schemas.postulacion_turno import PostulacionTurnoCreate


class PostulacionRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_turno_by_id(self, id_postulacion_turno: int) -> PostulacionTurno | None:
        return self.db.query(PostulacionTurno).filter(
            PostulacionTurno.id_postulacion_turno == id_postulacion_turno
        ).first()

    def list_turnos(self, skip: int = 0, limit: int = 100) -> list[PostulacionTurno]:
        return self.db.query(PostulacionTurno).order_by(
            PostulacionTurno.fecha_creacion.desc()
        ).offset(skip).limit(limit).all()

    def create_turno(self, data: PostulacionTurnoCreate, id_usuario: int) -> PostulacionTurno:
        turno = PostulacionTurno(
            estado_postulacion=EstadoPostulacion.PENDIENTE,
            fecha_inicio_postulacion=data.fecha_inicio_postulacion,
            fecha_cierre_postulacion=data.fecha_cierre_postulacion,
            fecha_contratacion=data.fecha_contratacion,
            hora_inicio=data.hora_inicio,
            hora_fin=data.hora_fin,
            tipo_labor=data.tipo_labor,
            especificacion_labor=data.especificacion_labor,
            valor_servicio_hora=data.valor_servicio_hora,
            id_usuario=id_usuario,
            id_empresa=data.id_empresa,
        )
        self.db.add(turno)
        self.db.commit()
        self.db.refresh(turno)
        return turno

    def get_postulado(self, id_postulacion_turno: int, id_usuario: int) -> Postulados | None:
        return self.db.query(Postulados).filter(
            Postulados.id_postulacion_turno == id_postulacion_turno,
            Postulados.id_usuario == id_usuario,
        ).first()

    def create_postulado(self, id_postulacion_turno: int, id_usuario: int) -> Postulados:
        from datetime import date

        postulado = Postulados(
            estado_postulacion=EstadoPostulacion.PENDIENTE,
            fecha_postulacion=date.today(),
            id_postulacion_turno=id_postulacion_turno,
            id_usuario=id_usuario,
        )
        self.db.add(postulado)
        self.db.commit()
        self.db.refresh(postulado)
        return postulado

    def list_postulados_por_usuario(self, id_usuario: int) -> list[Postulados]:
        return self.db.query(Postulados).filter(Postulados.id_usuario == id_usuario).all()

    def list_postulaciones_recibidas_por_empleador(self, id_usuario: int):
        return (
            self.db.query(
                Postulados.id_postulado.label("id_postulado"),
                Postulados.estado_postulacion.label("estado_postulacion"),
                Postulados.fecha_postulacion.label("fecha_postulacion"),
                Postulados.id_postulacion_turno.label("id_postulacion_turno"),
                (Usuario.nombre + " " + Usuario.apellido).label("nombre_trabajador"),
                PostulacionTurno.tipo_labor.label("tipo_labor"),
                PostulacionTurno.fecha_contratacion.label("fecha_contratacion"),
                PostulacionTurno.hora_inicio.label("hora_inicio"),
                PostulacionTurno.hora_fin.label("hora_fin"),
                PostulacionTurno.valor_servicio_hora.label("valor_servicio_hora"),
                Postulados.fecha_creacion.label("fecha_creacion"),
            )
            .join(PostulacionTurno, Postulados.id_postulacion_turno == PostulacionTurno.id_postulacion_turno)
            .join(Usuario, Postulados.id_usuario == Usuario.id_usuario)
            .filter(PostulacionTurno.id_usuario == id_usuario)
            .order_by(Postulados.fecha_creacion.desc())
            .all()
        )
