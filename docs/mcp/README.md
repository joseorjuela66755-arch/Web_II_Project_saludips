# Servidor MCP de SaludIPS (extra · semana 13)

Permite que una IA (Claude Desktop o el MCP Inspector) consulte y agende citas **a través de la API**. El servidor MCP es un cliente más: inicia sesión con una cuenta real, así que la validación con Zod, los permisos por rol y el rate limit siguen aplicando. No es un contenedor del `docker-compose`.

| Herramienta | Endpoint | Parámetros |
|---|---|---|
| `listar_medicos` | `GET /api/medicos` | — |
| `consultar_citas` | `GET /api/citas` | `estado?`, `fecha?`, `medicoId?`, `pacienteId?` |
| `agendar_cita` | `POST /api/citas` | `pacienteId`, `medicoId`, `fecha`, `hora`, `tipo?`, `prioridad?` |
| `cambiar_estado_cita` | `PATCH /api/citas/:id/estado` | `id`, `estado` |

## Puesta en marcha

```bash
cd servicios/mcp
npm install
cp .env.example .env        # SALUDIPS_API, MCP_EMAIL y MCP_PASSWORD
npm run inspector           # abre el MCP Inspector en el navegador
```

Con la API corriendo (`npm run dev` o `docker compose up`), en el Inspector: **Connect → Tools → List Tools** y ejecuta, por ejemplo, `agendar_cita` dos veces con el mismo horario: la primera responde con la cita creada y la segunda con `409`.

## Claude Desktop

Copia el bloque de `servicios/mcp/claude_desktop_config.example.json` en el archivo de configuración de Claude Desktop (Settings → Developer → Edit Config), cambia la ruta por la de tu clon y reinicia Claude Desktop. Luego prueba con: *"¿Qué citas programadas tiene la Dra. Ana Restrepo el 15 de diciembre?"*.

> Nota técnica: el MCP habla JSON-RPC por stdio, por eso el código nunca usa `console.log` (rompería el protocolo).

Capturas para la sustentación: guárdalas en `docs/mcp/` (Inspector con la lista de herramientas y una llamada exitosa).
