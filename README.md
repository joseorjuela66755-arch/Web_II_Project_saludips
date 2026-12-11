# SaludIPS

Plataforma de gestión de citas médicas, historia clínica y órdenes médicas para una IPS colombiana, construida como **arquitectura de microservicios**: API Gateway, Core (Express + Prisma + PostgreSQL + Redis), microservicio de notificaciones y PDF, todo orquestado con Docker Compose y probado en CI con GitHub Actions.

## Integrantes
- José Alejandro Orjuela Moreno
- Jhonatan Gómez Toro

**Curso:** Programación Web 2 (238G8F) · Universidad de Caldas · 2026-2 · **Docente:** Cristian Camilo Echeverry

## Descripción del dominio
SaludIPS centraliza el agendamiento de citas médicas y exámenes de una IPS. La transacción central es **agendar una cita sin doble reserva**. Los médicos diligencian la **historia clínica** (signos vitales, CIE-10) y emiten **órdenes médicas en PDF**; los pacientes reciben **recordatorios** por correo, SMS (simulado) y en la app. Roles: ADMIN, ADMINISTRATIVO, MEDICO y PACIENTE.

---

## Arquitectura de microservicios

```
                         ┌──────────────────────────────────────────── red interna "saludips" (Docker) ───┐
                         │                                                                                │
 Navegador / Postman     │   ┌─────────────────────┐   /api, /socket.io, /, /api-docs   ┌──────────────┐  │
 ──── http://localhost:4000 ─►│  gateway  :4000     │──────────────────────────────────►│  core :4001  │──┼──► db (PostgreSQL 16)
 (ÚNICO puerto publicado)│   │  http-proxy-        │                                    │  Express 5   │  │
                         │   │  middleware         │   /pdf/*                           │  Prisma      │──┼──► cache (Redis 7)
                         │   │  X-Request-Id, logs │───────────────┐                    │  Socket.IO   │  │
                         │   └─────────────────────┘               ▼                    │  JWT, Zod    │  │
                         │                              ┌──────────────────────────┐    └──────┬───────┘  │
                         │                              │ notificaciones-pdf :4002 │◄──────────┘          │
                         │                              │ PDFKit + Nodemailer      │  POST /interno/correo│
                         │                              │ (sin base de datos)      │  (X-Clave-Interna)   │
                         │                              └────────────┬─────────────┘                      │
                         │                                           │ GET /api/ordenes/:id con el token  │
                         │                                           └──────────► core (autoriza: 401/404)│
                         └────────────────────────────────────────────────────────────────────────────────┘
```

| Servicio | Carpeta | Puerto | Responsabilidad |
|---|---|---|---|
| **gateway** | `servicios/gateway` | **4000** (publicado) | Única puerta de entrada. Enruta `/pdf/*` al microservicio y todo lo demás (`/api`, `/socket.io`, interfaz, Swagger) al Core. Reenvía WebSockets, agrega `X-Forwarded-For` y `X-Request-Id`, responde 502 si un servicio cae. `GET /gateway/salud` muestra el estado de todos |
| **core** | raíz (`src/`) | 4001 (interno) | API REST: auth JWT con roles, citas transaccionales, historia clínica, órdenes, notificaciones, tablero, Socket.IO, interfaz web. Caché Redis de médicos. Swagger en `/api-docs` |
| **notificaciones-pdf** | `servicios/notificaciones-pdf` | 4002 (interno) | Genera la historia clínica y las órdenes en **PDF** (PDFKit) y envía los **correos** (Nodemailer). No tiene base de datos: pide los datos al Core con el **mismo token del usuario**, así la autorización vive en un solo lugar |
| **db** | imagen `postgres:16` | 5432 (interno) | Datos (volumen `saludips_data`) |
| **cache** | imagen `redis:7-alpine` | 6379 (interno) | Caché de `GET /api/medicos` (60 s, LRU, sin persistencia) |

**Decisiones clave**
- **Un solo puerto expuesto:** db, cache, core y notificaciones-pdf solo existen en la red interna. El microservicio no publica `/interno/*` (el gateway no lo enruta) y además exige `X-Clave-Interna` (comparación en tiempo constante).
- **Autorización centralizada:** al pedir `GET /pdf/ordenes/7`, el microservicio llama `GET /api/ordenes/7` al Core con el token del usuario. Si el Core responde 401 o 404 (orden ajena → IDOR), el PDF no se genera.
- **Caché que nunca tumba la API:** sin `REDIS_URL` o con Redis caído, `GET /api/medicos` responde desde PostgreSQL (`X-Cache: OFF`) en milisegundos; al volver Redis se reconecta solo.
- **Correo desacoplado:** el Core pide el correo por HTTP al microservicio; si este no responde, la cita se crea igual y el aviso queda como SIMULADO.
- **Trazabilidad:** el gateway asigna `X-Request-Id`; la misma petición se sigue en los logs (pino) del gateway, del Core y del microservicio.

## Tecnologías

| Área | Tecnologías |
|---|---|
| Backend | Node.js 24, Express 5, Prisma 5 (PostgreSQL 16), Zod (mensajes en español), JWT + bcryptjs |
| Microservicios | `http-proxy-middleware` (gateway), PDFKit, Nodemailer, comunicación HTTP interna con clave compartida |
| Caché | Redis 7 + `ioredis` (TTL 60 s, invalidación al crear/editar/activar/eliminar médicos) |
| Tiempo real | Socket.IO (salas por usuario, rol y paciente; atraviesa el gateway por WebSocket) |
| Seguridad | helmet (CSP estricta con hash del script embebido), CORS con lista blanca, `express-rate-limit` (global y de login), `trust proxy`, IDOR → 404, XSS (Zod + `textContent`) |
| Logs | pino + pino-pretty (JSON en producción) con `redact` de tokens y contraseñas |
| Documentación | Swagger (`swagger-ui-express`) en `/api-docs` · Postman en `docs/postman/` |
| Pruebas | Vitest + Supertest (Core contra PostgreSQL y Redis reales; gateway y microservicio con servicios falsos) |
| DevOps | Docker (3 imágenes), Docker Compose (5 servicios), GitHub Actions (3 jobs), Railway |
| Frontend | HTML + Bootstrap 5 + Bootstrap Icons servidos sin CDN, JavaScript sin framework |

---

## Ejecución con Docker (recomendado)

Requisitos: **Docker Desktop** abierto. (Node 24 solo si vas a correr pruebas o desarrollar fuera de Docker.)

```bash
# 1) Variables de entorno (una sola vez)
cp .env.example .env                 # Windows PowerShell: Copy-Item .env.example .env
#    Edita .env: JWT_SECRET, INTERNAL_API_KEY (claves largas y aleatorias), SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD
#    Generar una clave:  node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"

# 2) Construir y levantar los 5 servicios (las migraciones de Prisma se aplican solas al arrancar el core)
docker compose up -d --build
docker compose ps                    # todos deben quedar "running (healthy)"

# 3) Migraciones (verificación) y seed
docker compose exec core npx prisma migrate deploy
docker compose exec core npm run seed

# 4) Abrir
#    Interfaz:  http://localhost:4000        Swagger: http://localhost:4000/api-docs
#    Estado:    http://localhost:4000/gateway/salud
```

| Acción | Comando |
|---|---|
| Ver logs de todo / de un servicio | `docker compose logs -f` · `docker compose logs -f core` |
| Pruebas del Core dentro del contenedor | `docker compose exec core npm test` |
| Reiniciar un servicio | `docker compose restart core` |
| Detener (conserva los datos) | `docker compose down` |
| Detener y **borrar** la base | `docker compose down -v` |
| Si el puerto 4000 está ocupado | define `GATEWAY_PORT=4005` en `.env` y entra por http://localhost:4005 (agrega ese origen a `ORIGENES_PERMITIDOS`) |

> Si vienes de la versión anterior (contenedores `saludips-db` / `saludips-api`), ejecuta una vez `docker compose down --remove-orphans` antes de levantar la nueva arquitectura. El volumen de datos `saludips_data` se conserva.

## Desarrollo sin Docker (cada servicio con Node)

```bash
npm install && npm run servicios:instalar     # dependencias del core, del gateway y del microservicio
# .env: DATABASE_URL a tu PostgreSQL, REDIS_URL=redis://localhost:6379, NOTIFICACIONES_URL=http://localhost:4002
npx prisma migrate dev && npm run seed
npm run dev            # core      → http://localhost:4001
npm run dev:pdf        # pdf       → http://localhost:4002   (otra terminal; usa INTERNAL_API_KEY del entorno)
npm run dev:gateway    # gateway   → http://localhost:4000   (otra terminal)
```

## Pruebas automatizadas (Vitest + Supertest)

| Suite | Comando | Qué cubre |
|---|---|---|
| Core | `npm test` (`vitest run`) | **36 pruebas** contra PostgreSQL real: `requisitos.test.js` (**login 200**, **ruta protegida sin token 401**, **flujo completo: crear cita y verificar en la base**), `publico.test.js` (salud, 401, 400, helmet, CORS, Swagger), `citas.test.js` (409 sin cambios, IDOR 404, 403), `entrega-final.test.js` (registro, recuperación, CRUD, historia, órdenes, **PDF real por el microservicio**, recordatorios, cancelación, tablero), `cache.test.js` (MISS → HIT, invalidación) y `cache-caida.test.js` (Redis caído → 200 desde PostgreSQL) |
| Gateway | `npm --prefix servicios/gateway test` | 7 pruebas: enrutamiento, Host conservado, `X-Forwarded-For`, `X-Request-Id`, WebSocket de Socket.IO, `/interno` no expuesto, 502/503 |
| notificaciones-pdf | `npm --prefix servicios/notificaciones-pdf test` | 9 pruebas: PDF de orden e historia, 401/404 delegados al Core, 400, 503, clave interna, validación del correo |
| Todo | `npm run test:todo` | Las tres suites |

Requisitos del Core: base migrada y seed con `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`. Las pruebas crean sus propios usuarios (`@pruebas.saludips.test`), los borran al final y nunca envían correos. Sin `REDIS_URL` las pruebas de caché se omiten.

## Endpoints principales

| Módulo | Endpoints |
|---|---|
| Auth | `POST /api/auth/register` · `POST /api/auth/login` (documento o correo, 10 intentos/15 min) · `POST /api/auth/olvide-password` · `POST /api/auth/restablecer-password` · `GET/PUT /api/auth/perfil` |
| Citas | `GET/POST /api/citas` (transacción + `FOR UPDATE`, 409 si choca) · `PATCH /api/citas/:id/cancelar` · `PATCH /api/citas/:id/estado` · `POST /api/citas/:id/recordatorio` |
| Médicos (Redis) | `GET /api/medicos` (cabecera `X-Cache: HIT/MISS/OFF`) · `POST/PUT/DELETE /api/medicos/:id` (ADMIN, invalidan la caché) |
| Historia y órdenes | `POST/GET /api/citas/:id/historia` · `GET /api/pacientes/:id/historia` · `POST /api/citas/:id/ordenes` · `GET /api/ordenes/:id` |
| **PDFs (microservicio)** | `GET /pdf/ordenes/:id` · `GET /pdf/pacientes/:id/historia` (`?descargar=1` para adjunto) |
| Notificaciones | `GET /api/notificaciones` · `PATCH /api/notificaciones/:id/leida` · `POST /api/notificaciones/recordatorios/ejecutar` |
| Administración | `GET/POST/PUT/DELETE /api/usuarios` · `PATCH /api/usuarios/:id/estado` · `GET /api/tablero` |
| Sistema | `GET /salud` (core + estado de Redis) · `GET /gateway/salud` · `GET /api-docs` |

Swagger documenta 21 rutas (Auth, Citas, Médicos, Historia, **PDFs**, Notificaciones, Usuarios, Sistema) con `bearerAuth`: haz login, copia el token y pégalo en **Authorize**. Postman: `docs/postman/SaludIPS-EntregaFinal.postman_collection.json` (27 peticiones, 36 aserciones, `baseUrl = http://localhost:4000`; ajusta `adminEmail`/`adminPassword` a tu `.env`).

## Política de acceso

| Recurso | ADMIN | ADMINISTRATIVO | MEDICO | PACIENTE |
|---|---|---|---|---|
| Listar / ver pacientes | ✔ | ✔ | ✔ | solo su ficha (ajena → 404) |
| Agendar cita | ✔ | ✔ | ✘ | solo para sí mismo |
| Cancelar cita | ✔ | ✔ | ✘ | solo las suyas, con 2 h de anticipación |
| Registrar historia / emitir órdenes | ✔ | ✘ | solo sus citas | ✘ |
| Ver historia y PDF | ✔ | ✘ | ✔ | solo la propia (ajena → 404) |
| CRUD de médicos y usuarios | ✔ | ✘ | ✘ | ✘ |

Sin token → `401` · rol sin permiso → `403` · recurso ajeno → `404` (IDOR) · cuenta desactivada → sus tokens dejan de servir al instante.

## Seguridad y calidad

| Control | Implementación |
|---|---|
| helmet | CSP con `script-src 'self'` + hash del único script embebido; `X-Powered-By` oculto en los 3 servicios |
| Rate limit | 300 peticiones/min por IP (global) · login/registro 10 cada 15 min · `TRUST_PROXY=1` detrás del gateway: un `X-Forwarded-For` falsificado no evita el bloqueo |
| CORS | Lista blanca `ORIGENES_PERMITIDOS` en Express y Socket.IO (la interfaz entra por el mismo origen del gateway) |
| SQL / XSS | Solo Prisma y `$queryRaw` parametrizado · Zod rechaza `<` `>` en textos libres · correos con HTML escapado |
| Secretos | `.env` fuera del repo; `JWT_SECRET` e `INTERNAL_API_KEY` obligatorios; seed sin usuarios escritos en el código |
| Errores | `asyncHandler` + `manejadorErrores` único; en producción un 500 nunca muestra el detalle |
| Logs | pino en los 3 servicios, con `X-Request-Id` y `redact` de `authorization`/`password` |

## CI/CD (GitHub Actions)

`.github/workflows/ci.yml` corre en cada push/PR a `main`:
1. **core:** PostgreSQL 16 + Redis 7 → `npm ci` → `prisma generate` → `migrate deploy` → seed → `npm test` (incluye la integración real con notificaciones-pdf).
2. **servicios:** matriz `gateway` / `notificaciones-pdf` → `npm ci` → `npm test`.
3. **docker** (si 1 y 2 pasan): `docker compose config` y `docker compose build` de las 3 imágenes.

## Despliegue en Railway

Crea un proyecto con **5 servicios** desde este repositorio: PostgreSQL y Redis (plantillas de Railway) y tres servicios de código, cada uno con su **Root Directory**:

| Servicio | Root Directory | Variables |
|---|---|---|
| core | `/` (usa `railway.json`) | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `REDIS_URL=${{Redis.REDIS_URL}}`, `NOTIFICACIONES_URL=http://notificaciones-pdf.railway.internal:4002`, `INTERNAL_API_KEY`, `JWT_SECRET` (nuevos, no los locales), `NODE_ENV=production`, `TRUST_PROXY=2`, `ORIGENES_PERMITIDOS=https://<gateway>.up.railway.app`, `APP_URL`, `SEED_ADMIN_*`, `PORT=4001` |
| notificaciones-pdf | `servicios/notificaciones-pdf` | `CORE_URL=http://core.railway.internal:4001`, `INTERNAL_API_KEY` (la misma), `PORT=4002`, `SMTP_*` |
| gateway | `servicios/gateway` | `CORE_URL=http://core.railway.internal:4001`, `PDF_URL=http://notificaciones-pdf.railway.internal:4002` · **Generate Domain** solo aquí |

Activa **Wait for CI** en cada servicio. Seed de producción desde tu máquina con la URL pública de Postgres: `DATABASE_URL="<DATABASE_PUBLIC_URL>" NODE_ENV=production npm run seed`.

## Usuarios
No hay usuarios escritos en el código. `npm run seed` crea solo la cuenta **ADMIN** (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`). Con `SEED_DEMO=true` (nunca en producción) agrega 3 médicos, 1 administrativo, 2 pacientes, citas, una historia y una orden, con la contraseña `SEED_DEMO_PASSWORD`. Los pacientes se registran desde **Regístrate**; los médicos los crea el ADMIN en **Médicos**.

## Variables de entorno

| Variable | Servicio | Descripción |
|---|---|---|
| `JWT_SECRET` | core | **Obligatoria.** Firma de los tokens |
| `INTERNAL_API_KEY` | core, pdf | **Obligatoria.** Clave compartida para `POST /interno/correo` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | core | **Obligatorias para el seed y las pruebas** |
| `DATABASE_URL`, `REDIS_URL`, `NOTIFICACIONES_URL` | core | En Docker las fija `docker-compose.yml` |
| `CORE_URL`, `PDF_URL` | gateway, pdf | URLs internas (en Docker: `http://core:4001`, `http://notificaciones-pdf:4002`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | pdf | Correo real; sin `SMTP_HOST` queda SIMULADO |
| `ORIGENES_PERMITIDOS`, `TRUST_PROXY`, `RATE_LIMIT_GLOBAL`, `RATE_LIMIT_LOGIN` | core | Seguridad |
| `GATEWAY_PORT` | compose | Puerto del host (4000) |
| `JWT_EXPIRES_IN`, `APP_URL`, `LOG_LEVEL`, `RECORDATORIO_HORAS_ANTES`, `RECORDATORIOS_INTERVALO_MS`, `CANCELACION_HORAS_MINIMAS`, `SEED_DEMO`, `SEED_DEMO_PASSWORD` | core | Opcionales |
| `IPS_NOMBRE`, `IPS_NIT`, `IPS_DIRECCION`, `IPS_TELEFONO` | pdf | Encabezado de los PDF |

## Estructura

```
saludips/
├── .github/workflows/ci.yml        CI: core (Postgres + Redis + vitest), servicios (matriz), docker
├── docker-compose.yml              5 servicios: gateway, core, notificaciones-pdf, db, cache
├── Dockerfile, .dockerignore       imagen del core (puerto 4001)
├── vitest.config.js                pruebas del core en serie (comparten la base)
├── prisma/                         schema.prisma, migrations/, seed.js
├── public/                         interfaz web (Bootstrap): index.html, css/, js/app.js, img/
├── src/                            CORE
│   ├── app.js, server.js           Express (helmet, CORS, rate limit, Swagger) + Socket.IO, puerto 4001
│   ├── config/                     database (Prisma), cache (Redis, ioredis), cors
│   ├── docs/openapi.js             contrato OpenAPI en /api-docs
│   ├── routes/ controllers/ services/ middlewares/ sockets/ utils/
│   └── services/email.service.js   cliente HTTP del microservicio de notificaciones
├── servicios/
│   ├── gateway/                    API Gateway (http-proxy-middleware) · src/, tests/, Dockerfile
│   ├── notificaciones-pdf/         PDFKit + Nodemailer · src/pdf/plantillas.js, src/correo.js, tests/, Dockerfile
│   └── mcp/                        servidor MCP (extra): herramientas del dominio para una IA
├── tests/                          vitest + supertest del core (requisitos, citas, caché, entrega final)
├── scripts/escuchar-citas.mjs      escucha Socket.IO por consola (npm run escuchar -- <TOKEN>)
└── docs/                           diagramas, api.md, arquitectura.md, postman/, ejemplos/ (PDF de muestra), mcp/
```

PDF de ejemplo en `docs/ejemplos/` (se regeneran con `npm run pdf:ejemplos`). Servidor nativo de la Semana 3: `npm run nativo`.
