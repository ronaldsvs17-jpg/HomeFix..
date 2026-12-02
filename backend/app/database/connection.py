"""
Motor de conexion a PostgreSQL (SQLAlchemy + driver psycopg3).
La base de datos ya existe con su esquema completo (ver database/baseDB.sql):
este backend NO crea tablas, solo se conecta al esquema existente.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base

from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
)

Base = declarative_base()
