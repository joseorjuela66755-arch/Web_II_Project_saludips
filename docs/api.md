# API SaludIPS — Semanas 5 a 7

Base URL: `http://localhost:4000/api` (API Gateway; el Core corre internamente en el 4001). Los PDF: `http://localhost:4000/pdf/...` (microservicio notificaciones-pdf).

## Pacientes

| Método | Ruta | 2xx | 4xx/5xx |
|---|---|---|---|
| GET | `/pacientes` | 200 | — |
| GET | `/pacientes/:id` | 200 | 400 (id inválido), 404 |
| POST | `/pacientes` | 201 | 400 (Zod), 409 (documento duplicado) |
| PUT | `/pacientes/:id` | 200 | 400, 404 |
| DELETE | `/pacientes/:id` | 204 | 400, 404 |

**POST /pacientes** — request:
```json
{ "nombre": "Mariana Pérez", "documento": "1017654321", "epsNombre": "Sanitas", "fechaNacimiento": "1999-05-02" }
```
response `201`:
```json
{ "id": 3, "nombre": "Mariana Pérez", "documento": "1017654321", "epsNombre": "Sanitas", "fechaNacimiento": "1999-05-02T00:00:00.000Z", "creadoEn": "2026-10-15T..." }
```
response `409` (documento repetido):
```json
{ "error": "Ya existe un paciente con documento \"1017654321\"" }
```

## Citas (Semana 7)

| Método | Ruta | 2xx | 4xx/5xx |
|---|---|---|---|
| GET | `/citas?medicoId=&pacienteId=&estado=&fecha=` | 200 | 400 (filtro inválido) |
| GET | `/citas/medico/:id?estado=&fecha=` | 200 (médico + sus citas con paciente) | 400, 404 (médico no existe) |
| GET | `/citas/paciente/:id?estado=&fecha=` | 200 (paciente + sus citas con médico) | 400, 404 (paciente no existe) |
| GET | `/citas/:id` | 200 | 400, 404 |
| POST | `/citas` | 201 | 400 (Zod / paciente o médico inexistente), 409 (médico o paciente ocupado a esa hora) |
| PATCH | `/citas/:id/estado` | 200 | 400, 404 |

`fecha` se envía siempre como `YYYY-MM-DD`; `hora` como `HH:MM`. Estados: `PROGRAMADA`, `ATENDIDA`, `CANCELADA`, `NO_ASISTIO`.

**POST /citas** — request:
```json
{ "pacienteId": 1, "medicoId": 1, "fecha": "2026-11-10", "hora": "09:00", "tipo": "CONSULTA" }
```
response `201` (incluye datos mínimos de paciente y médico):
```json
{ "id": 7, "fecha": "2026-11-10T00:00:00.000Z", "hora": "09:00", "tipo": "CONSULTA", "estado": "PROGRAMADA", "prioridad": false,
  "paciente": { "id": 1, "nombre": "Laura Gómez", "documento": "1053812345", "epsNombre": "Nueva EPS" },
  "medico": { "id": 1, "nombre": "Dra. Ana Restrepo", "especialidad": "Medicina General" } }
```
response `409` (una sola de las dos):
```json
{ "error": "El médico ya tiene una cita programada en ese horario" }
{ "error": "El paciente ya tiene una cita programada en ese horario" }
```
Agendar es una transacción: se bloquean las filas del médico y del paciente (`SELECT ... FOR UPDATE`, siempre en ese orden) antes de validar, de modo que dos peticiones simultáneas por el mismo horario no pueden crear dos citas. Una cita `CANCELADA`, `ATENDIDA` o `NO_ASISTIO` no ocupa el horario.

**GET /citas/medico/:id** — response `200`:
```json
{ "medico": { "id": 1, "nombre": "Dra. Ana Restrepo", "especialidad": "Medicina General" },
  "citas": [ { "id": 7, "fecha": "2026-11-10T00:00:00.000Z", "hora": "09:00", "tipo": "CONSULTA", "estado": "PROGRAMADA", "prioridad": false,
               "paciente": { "id": 1, "nombre": "Laura Gómez", "documento": "1053812345", "epsNombre": "Nueva EPS" } } ] }
```

**PATCH /citas/:id/estado** — marcar inasistencia (dispara reasignación automática si hay una cita prioritaria posterior el mismo día):
```json
{ "estado": "NO_ASISTIO" }
```
response `200`:
```json
{ "cita": { "id": 5, "estado": "NO_ASISTIO", "...": "..." }, "reasignada": { "id": 8, "hora": "09:00", "...": "..." } }
```
`reasignada: null` cuando no había ninguna cita prioritaria esperando ese horario.

## Exámenes (subrecurso de Cita)

| Método | Ruta | 2xx | 4xx/5xx |
|---|---|---|---|
| POST | `/citas/:id/examenes` | 201 | 400 (cita no es tipo EXAMEN), 404, 409 (cita cancelada/no asistida) |
| GET | `/citas/:id/examenes` | 200 | 400 |

## Factura (subrecurso de Cita)

| Método | Ruta | 2xx | 4xx/5xx |
|---|---|---|---|
| POST | `/citas/:id/factura` | 201 | 400 (Zod), 404, 409 (cita no ATENDIDA o ya facturada) |
| GET | `/citas/:id/factura` | 200 | 404 (sin factura) |

## Autenticación y roles (Hito 3)

Todas las rutas de `/api/pacientes` y `/api/citas` exigen `Authorization: Bearer <token>`. Sin token o con token inválido → `401`; con rol no permitido → `403`.

| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| POST | `/api/auth/register` | público (solo crea PACIENTE; otros roles requieren token ADMIN) | 201 `{ usuario }`; 400, 403, 409 |
| POST | `/api/auth/login` | público | 200 `{ token, tipo, expiraEn, usuario }`; 401 `Credenciales inválidas` |
| GET | `/api/auth/perfil` | autenticado | 200 usuario; 401 |

Matriz de permisos por rol: ver `README.md`. Evento Socket.IO `nueva-cita`: conexión con `auth: { token }`; se emite a ADMIN, ADMINISTRATIVO, el médico y el paciente de la cita.


## Entrega final — cambios en el contrato

| Método | Ruta | Acceso | Respuestas |
|---|---|---|---|
| GET | `/salud` | público | 200 `{ ok: true, entorno }` |
| GET | `/api/medicos` | cualquier usuario autenticado | 200 `[{ id, nombre, especialidad }]`; 401 |
| GET | `/api-docs` | público | Swagger UI (contrato en `src/docs/openapi.js`) |

- **IDOR:** `GET /api/citas/:id` (y sus subrecursos), `GET /api/pacientes/:id` y `GET /api/citas/paciente/:id` responden **404** cuando el recurso es de otra persona, igual que si no existiera.
- **Rate limit:** `POST /api/auth/login` y `POST /api/auth/register` → 10 intentos cada 15 min por IP (el 11 responde **429**). Límite global: 300 peticiones/min por IP.
- **CORS:** un `Origin` fuera de `ORIGENES_PERMITIDOS` (y distinto del propio host) responde **403**.
- **XSS:** los campos de texto libre con `<` o `>` responden **400**.
- **Socket.IO:** además de `nueva-cita`, se emite `cita-actualizada` `{ id, estado, hora }` al cambiar el estado o al reasignar por `NO_ASISTIO` (mismas salas: personal, médico y paciente de la cita).


## Entrega final — portal de usuarios, historia clínica, órdenes y recordatorios

Contrato completo y probable en `/api-docs` (Swagger). Resumen:

| Método | Ruta | Acceso | Respuestas |
|---|---|---|---|
| POST | `/api/auth/register` | público (rate limit) | 201 cuenta PACIENTE + ficha · 400 por campo · 409 correo/documento repetido |
| POST | `/api/auth/login` | público (rate limit) | 200 `{ token, usuario }` con `{email,password}` o `{tipoDocumento,documento,password}` · 401 · 403 cuenta inactiva |
| POST | `/api/auth/olvide-password` | público (rate limit) | 200 mensaje genérico (+ `enlaceDemo` solo en desarrollo sin SMTP) |
| POST | `/api/auth/restablecer-password` | público (rate limit) | 200 · 400 enlace inválido/vencido/usado |
| PUT | `/api/auth/perfil` · `/api/auth/password` | autenticado | 200 · 400 |
| PATCH | `/api/citas/:id/cancelar` | ADMIN, ADMINISTRATIVO, PACIENTE dueño | 200 · 404 ajena · 409 no programada / sin anticipación |
| POST | `/api/citas/:id/recordatorio` | personal o PACIENTE dueño | 201 `{ creadas, yaEnviado, notificaciones }` |
| POST · GET | `/api/citas/:id/historia` | médico de la cita o ADMIN (GET: + paciente dueño) | 201 · 403 · 409 ya registrada |
| POST | `/api/citas/:id/ordenes` | médico de la cita o ADMIN | 201 `{ numero: "OM-2026-000123", ... }` |
| GET | `/api/pacientes/:id/historia` · `/ordenes` | ADMIN, MEDICO, PACIENTE dueño | 200 JSON · 404 ajena |
| GET | `/pdf/pacientes/:id/historia` (microservicio) | ADMIN, MEDICO, PACIENTE dueño | `application/pdf` · 401 · 404 ajena |
| GET | `/api/ordenes/:id` | ADMIN, MEDICO, PACIENTE dueño | 200 · 404 |
| GET | `/pdf/ordenes/:id` (microservicio) | ADMIN, MEDICO, PACIENTE dueño | `application/pdf` · 401 · 404 ajena |
| GET · PATCH | `/api/notificaciones` · `/:id/leida` · `/leidas` | autenticado (las suyas) | 200 |
| GET · POST | `/api/notificaciones/bitacora` · `/recordatorios/ejecutar` | ADMIN, ADMINISTRATIVO | 200 |
| GET · POST · PUT · DELETE | `/api/medicos` · `/api/medicos/:id` | GET: autenticado (activos) · resto: ADMIN | 201 · 204 · 409 con historial |
| GET · POST · PUT · PATCH · DELETE | `/api/usuarios` · `/:id` · `/:id/estado` | ADMIN | 200 · 201 · 204 · 409 |
| GET | `/api/tablero` | autenticado | indicadores según el rol |

Eventos Socket.IO: `nueva-cita`, `cita-actualizada` y **`notificacion`** (salas `usuario:<id>` y `paciente:<id>`).
