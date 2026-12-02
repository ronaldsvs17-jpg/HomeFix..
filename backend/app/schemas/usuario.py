"""Schemas Pydantic para Usuario y Ubicacion (se registran juntos)."""
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, ConfigDict, field_validator

from app.models.usuario import TipoDocumento, Sexo, RolUsuario, EstadoCuentaInterno
from app.models.ubicacion import CiudadLista, LocalidadLista


class UbicacionCreate(BaseModel):
    numero_direccion: str
    ciudad_lista: CiudadLista
    localidad_lista: LocalidadLista
    barrio: str


class UbicacionResponse(UbicacionCreate):
    model_config = ConfigDict(from_attributes=True)
    id_ubicacion: int


class UsuarioCreate(BaseModel):
    tipo_documento: TipoDocumento
    numero_documento: str
    nombre: str
    apellido: str
    fecha_nacimiento: date
    sexo: Sexo
    telefono: str
    email: EmailStr
    password: str
    rol_usuario: RolUsuario
    ubicacion: UbicacionCreate

    @field_validator("fecha_nacimiento")
    @classmethod
    def debe_ser_mayor_de_edad(cls, value: date) -> date:
        hoy = date.today()
        edad = hoy.year - value.year - ((hoy.month, hoy.day) < (value.month, value.day))
        if edad < 18:
            raise ValueError("El usuario debe ser mayor de 18 años")
        return value


class UsuarioUpdate(BaseModel):
    nombre: Optional[str] = None
    apellido: Optional[str] = None
    telefono: Optional[str] = None
    estado_cuenta_interno: Optional[EstadoCuentaInterno] = None


class UsuarioResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id_usuario: int
    tipo_documento: TipoDocumento
    numero_documento: str
    nombre: str
    apellido: str
    fecha_nacimiento: date
    sexo: Sexo
    telefono: str
    email: EmailStr
    estado_cuenta_interno: EstadoCuentaInterno
    rol_usuario: RolUsuario
    fecha_creacion: datetime
