# HomeFix

Plataforma de intermediación de servicios del hogar con tres roles:

- **Administrador**
- **Empleador (Contratista)**
- **Empleado (Trabajador)**

## Estructura del proyecto

```
HomeFix/
├── backend/          # FastAPI + SQLAlchemy + PostgreSQL
├── frontend/         # React + TypeScript + Vite
├── database/         # Esquema SQL (baseDB.sql)
├── render.yaml       # Blueprint para desplegar en Render
└── README.md
```

## Autenticación y verificación por correo

Flujo centrado en el backend (enlace, no código en pantalla):

1. El usuario completa el registro en el frontend.
2. El frontend envía los datos a `POST /api/v1/auth/request-verification`.
3. El **backend genera** un token seguro (`secrets.token_urlsafe`), guarda su **hash** en `verificacion_pendiente` con el payload de registro, y envía un **enlace** por correo:
   `${FRONTEND_URL}/verificar-correo?token=...`
4. El usuario abre el enlace; la ruta React valida el token con `POST /api/v1/auth/verify-and-register`.
5. El backend comprueba hash, expiración e intentos, crea la cuenta e inicia sesión (JWT).
6. Reenvío: `POST /api/v1/auth/resend-verification` con `{ "email": "..." }`.

El token **nunca** se muestra en la UI ni se guarda en el navegador.

La tabla `verificacion_pendiente` se crea al arrancar el backend (o con `backend/database/verificacion_pendiente.sql`).

### Configurar SendGrid (SMTP)

1. Cuenta en [SendGrid](https://sendgrid.com).
2. **API Key**: Settings → API Keys → Create API Key → permiso *Mail Send*. Copia la clave (`SG....`).
3. **Remitente verificado**: Settings → Sender Authentication → *Verify a Single Sender* (o Domain Authentication). Ese correo es `EMAIL_FROM`.
4. Copia `backend/.env.example` → `backend/.env` y completa:

```env
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASSWORD=SG.tu_api_key_aqui
EMAIL_FROM=noreply@tudominio.com
EMAIL_FROM_NAME=HomeFix
FRONTEND_URL=http://localhost:5173
```

| Variable        | Valor |
|-----------------|--------|
| `SMTP_HOST`     | `smtp.sendgrid.net` |
| `SMTP_PORT`     | `587` (STARTTLS) |
| `SMTP_USER`     | exactamente `apikey` |
| `SMTP_PASSWORD` | API Key completa (`SG....`) |
| `EMAIL_FROM`    | correo **verificado** en SendGrid |
| `FRONTEND_URL`  | base del frontend (enlaces del correo) |

Sin SMTP configurado, el enlace se imprime en los **logs del servidor** (modo desarrollo) y el endpoint responde con mensaje claro; no se inventa un código en pantalla.

**Render:** en el servicio backend, Environment → define `SMTP_PASSWORD` y `EMAIL_FROM` (el resto ya viene en `render.yaml`: host, port, user).

## Desarrollo local

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # ajusta DATABASE_URL y JWT
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:8000/api/v1
npm run dev
```

### Base de datos

Ejecuta el script `database/baseDB.sql` en un PostgreSQL (local o en la nube).

## Despliegue en Render (virtualización)

1. Sube este repositorio a GitHub/GitLab.
2. En [Render](https://render.com) → **New** → **Blueprint** y selecciona el repo (usa `render.yaml`).
3. Render creará:
   - Servicio web **homefix-backend** (Docker)
   - Servicio web **homefix-frontend** (Docker)
   - Base de datos Postgres **homefix-db** (plan free)
4. Tras el primer deploy:
   - En el servicio de **backend** (Dashboard → Environment) completa:
     - `SMTP_PASSWORD` = tu API Key de SendGrid (`SG....`)
     - `EMAIL_FROM` = el correo verificado en SendGrid
     - (ya vienen preconfigurados: `SMTP_HOST=smtp.sendgrid.net`, `SMTP_USER=apikey`, `SMTP_PORT=587`)
   - Ajusta `BACKEND_CORS_ORIGINS` con la URL real del frontend (`https://homefix-frontend-xxxx.onrender.com`).
   - En el **frontend**, ajusta `VITE_API_URL` a `https://homefix-backend-xxxx.onrender.com/api/v1` y vuelve a desplegar.
5. **Importante – connection string de Postgres**:  
   Render suele entregar `postgres://...`. SQLAlchemy + psycopg necesita `postgresql+psycopg://...`.  
   Sustituye el esquema en la variable `DATABASE_URL` si hace falta, o usa un script de arranque que lo normalice.
6. Carga el esquema: conéctate a la base de Render y ejecuta `database/baseDB.sql`.

### Notas sobre el plan free de Render

- Los servicios free se “duermen” tras inactividad; el primer request puede tardar ~30–60 s.
- El disco es efímero; no guardes archivos importantes en el contenedor.
- Para producción real conviene plan de pago y un proveedor de correo (Resend, SendGrid, etc.).

## Roles y flujo principal

| Rol            | Puede |
|----------------|-------|
| Empleado       | Ver ofertas, postularse, gestionar hoja de vida |
| Contratista    | Publicar turnos/ofertas, ver postulados, gestionar empresa |
| Administrador  | Gestión global (según endpoints implementados) |

## API

Documentación interactiva (local):

- Swagger: http://localhost:8000/docs  
- OpenAPI: http://localhost:8000/api/v1/openapi.json  

Endpoints de auth relevantes:

- `POST /api/v1/auth/register` – crea usuario (tras verificar token)
- `POST /api/v1/auth/login`
- `GET  /api/v1/auth/me`
- `POST /api/v1/auth/send-verification-token` – envía el token de seguridad al correo
