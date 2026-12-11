// servicios/mcp/src/api.js — Semana 13: cliente HTTP de la API de SaludIPS para el servidor MCP
// El MCP es "un cliente más": inicia sesión y llama a los endpoints existentes, así que la validación (Zod),
// los permisos por rol y el rate limit de la API siguen aplicando. Si un token expira (401), se renueva UNA vez.
// OJO: este proceso habla JSON-RPC por stdout; nunca usar console.log aquí (rompería el protocolo).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'), quiet: true });

const BASE = (process.env.SALUDIPS_API ?? 'http://localhost:4000').replace(/\/$/, '');
const TIEMPO_MAXIMO_MS = 5000;
let token = null;

async function peticion(ruta, { method = 'GET', body, conToken = true } = {}) {
  const resp = await fetch(`${BASE}${ruta}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(conToken && token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
  });
  const datos = await resp.json().catch(() => null);
  return { status: resp.status, ok: resp.ok, datos };
}

async function iniciarSesion() {
  const { ok, datos } = await peticion('/api/auth/login', {
    method: 'POST',
    conToken: false,
    body: { email: process.env.MCP_EMAIL, password: process.env.MCP_PASSWORD },
  });
  if (!ok) throw new Error(`No se pudo iniciar sesión en SaludIPS: ${datos?.error ?? 'sin respuesta'}`);
  token = datos.token;
}

// Llama a la API con token; ante 401 inicia sesión de nuevo y reintenta una sola vez
export async function api(ruta, opciones = {}) {
  if (!token) await iniciarSesion();
  let resp = await peticion(ruta, opciones);
  if (resp.status === 401) {
    await iniciarSesion();
    resp = await peticion(ruta, opciones);
  }
  if (!resp.ok) {
    const detalle = resp.datos?.detalles?.map((d) => `${d.campo}: ${d.mensaje}`).join('; ');
    throw new Error(`${resp.status} — ${detalle || resp.datos?.error || 'error de la API'}`);
  }
  return resp.datos;
}
