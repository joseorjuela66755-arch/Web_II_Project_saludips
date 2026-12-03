# SaludIPS

Plataforma de gestión de citas médicas, historial clínico y facturación electrónica para una IPS colombiana.

## Integrantes
- Alejandro Orjuela Moreno
- Jhonatan Gómez Toro

**Curso:** Programación Web 2 (238G8F) · Universidad de Caldas · 2026-2

## Descripción del dominio
SaludIPS centraliza el agendamiento de citas médicas y exámenes de una IPS, permite a los médicos consultar el historial clínico y apoyarse en recomendaciones de IA sobre resultados de exámenes, y genera facturación electrónica en PDF hacia la EPS. La transacción central es agendar una cita (con reasignación automática a pacientes con cita prioritaria si hay inasistencia). Roles: Administrador, Médico, Personal Administrativo y Paciente.

## Diagramas (docs/)
- `docs/casos-de-uso.png`, `docs/diagrama-clases.png`, `docs/diagrama-secuencia.png`, `docs/proceso-bpmn.png` — Hito 1
- `docs/arquitectura.md` — arquitectura por capas y trazabilidad Hito 1 → código
- `docs/api.md` — contrato REST (incluye la sección de autenticación y roles del Hito 3)
- `docs/postman/SaludIPS-Hito3.postman_collection.json` — colección con login por rol y pruebas 401/403

## Avances del Proyecto

| Hito | Contenido |
|---|---|
| Hito 1 | Diagramas (casos de uso, clases, secuencia, BPMN) |
| Hito 2 | API REST con Express + Prisma + PostgreSQL, agendamiento transaccional (`$transaction` + `FOR UPDATE`), errores globales, validación con Zod |
| **Hito 3 (Avance 2)** | **Autenticación JWT con roles** (ADMIN, MEDICO, ADMINISTRATIVO, PACIENTE), **correo de confirmación con Nodemailer**, **tiempo real con Socket.IO** (evento `nueva-cita`) y **contenedores con Docker** (API + PostgreSQL) |

### Qué hace cada pilar del Hito 3
- **JWT con roles:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/perfil`. El middleware `verificarToken` valida el token y recarga al usuario desde la base; `autorizarRoles(...)` restringe cada ruta.
- **Servicio externo:** `src/services/email.service.js` → `enviarConfirmacionCita(emailPaciente, detallesCita)` por SMTP. Si no hay SMTP configurado, la cita se crea igual y se registra un aviso.
- **Socket.IO:** el servidor HTTP comparte puerto con Express. Al crear una cita se emite `nueva-cita` solo a ADMIN, ADMINISTRATIVO, el médico de la cita y el paciente de la cita.
- **Docker:** `Dockerfile` + `docker-compose.yml` levantan la API (3000) y PostgreSQL (5432).

### Permisos por rol

| Recurso | ADMIN | ADMINISTRATIVO | MEDICO | PACIENTE |
|---|---|---|---|---|
| Listar pacientes | ✔ | ✔ | ✔ | ✘ |
| Ver ficha de paciente | ✔ | ✔ | ✔ | solo la propia |
| Crear / editar paciente | ✔ | ✔ | ✘ | ✘ |
| Eliminar paciente | ✔ | ✘ | ✘ | ✘ |
| Listar citas | todas | todas | solo las suyas | solo las suyas |
| Agendar cita | ✔ | ✔ | ✘ | solo para sí mismo |
| Cambiar estado de cita | ✔ | ✔ | solo sus citas | ✘ |
| Registrar exámenes | ✔ | ✘ | solo sus citas | ✘ |
| Generar factura | ✔ | ✔ | ✘ | ✘ |
| Ver exámenes / factura | ✔ | ✔ | sus citas | sus citas |

Registro público: solo crea PACIENTE. Crear MEDICO, ADMIN o ADMINISTRATIVO exige token de ADMIN.

## Puesta en marcha

### Opción A — Docker (API + base de datos)
```bash
cp .env.example .env          # en Windows PowerShell: Copy-Item .env.example .env
# Edita .env y define JWT_SECRET (obligatorio). Para correo real, completa SMTP_*.
docker compose up -d --build
docker compose exec saludips-api npm run seed
```
La API queda en http://localhost:3000. Las migraciones se aplican solas al arrancar el contenedor.

### Opción B — Local (base en Docker, API con Node)
```bash
npm install
cp .env.example .env          # define JWT_SECRET; ajusta el puerto en DATABASE_URL si cambias DB_PORT
docker compose up -d saludips-db
npx prisma migrate dev
npx prisma generate
npm run seed
npm run dev
```
Para la API local el `.env` debe tener `JWT_SECRET`; sin él el servidor no arranca.

### Probar Socket.IO
1. Haz login (`POST /api/auth/login`) y copia el `token`.
2. En otra terminal: `npm run escuchar -- <TOKEN>`
3. Agenda una cita con otro usuario autorizado; el listener imprime `NUEVA CITA #…`.

### Usuarios de prueba (seed, solo desarrollo)

| Rol | Email | Contraseña |
|---|---|---|
| ADMIN | alejandro@saludips.co | Admin123* |
| ADMINISTRATIVO | jhonatan@saludips.co | Staff123* |
| MEDICO (id 1) | ana.restrepo@saludips.co | Medico123* |
| MEDICO (id 4) | carlos.velez@saludips.co | Medico123* |
| PACIENTE | laura@saludips.co | Paciente123* |

Servidor nativo de la Semana 3 (sin Express, sin Prisma): `npm run nativo`.

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `DATABASE_URL` | sí (local) | Cadena de conexión PostgreSQL |
| `PORT` | no (3000) | Puerto de la API |
| `JWT_SECRET` | **sí** | Clave de firma de los tokens |
| `JWT_EXPIRES_IN` | no (1h) | Vigencia, con unidad (`15m`, `1h`, `7d`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | no | Servidor de correo; sin `SMTP_HOST` no se envían correos |
| `MAIL_FROM` | no | Remitente |
| `DB_PORT`, `API_PORT` | no | Puertos del host en docker compose |
| `CORS_ORIGIN` | no | Origen permitido para Socket.IO |
| `SEED_PACIENTE_EMAIL` | no | Correo real de Laura para recibir la confirmación en pruebas |

## Estructura

```
saludips/
├── docs/                      diagramas, arquitectura.md, api.md, postman/
├── prisma/schema.prisma       Usuario (passwordHash, Rol), Paciente, Cita, Examen, Factura
├── prisma/migrations/         incluye 20261203000000_hito3_auth_email_paciente
├── prisma/seed.js             usuarios con hash bcrypt
├── scripts/escuchar-citas.mjs cliente Socket.IO de consola
├── Dockerfile, .dockerignore, docker-compose.yml
├── src/app.js, src/server.js  Express + servidor HTTP compartido con Socket.IO
├── src/sockets/               Socket.IO (autenticación JWT, salas, nueva-cita)
├── src/routes/                auth, pacientes, citas
├── src/controllers/
├── src/services/              auth, email, citas, pacientes, ...
├── src/middlewares/           auth, role, cita, validate, errorHandler, ...
└── src/utils/                 errors, permisos, validators/
```
