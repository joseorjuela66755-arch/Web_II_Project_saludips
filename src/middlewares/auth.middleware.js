// src/middlewares/auth.middleware.js — Hito 3: verificación del token JWT (Semana 16: sin try/catch, con asyncHandler)
// Deja el usuario autenticado en req.usuario: { id, nombre, email, rol, especialidad, paciente }
import { obtenerUsuarioDesdeToken } from '../services/auth.service.js';
import { noAutenticado } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// Lee "Authorization: Bearer <token>". Devuelve null si el encabezado no viene.
function extraerToken(req) {
  const encabezado = req.headers.authorization;
  if (!encabezado) return null;
  const [esquema, token] = encabezado.split(' ');
  if (esquema?.toLowerCase() !== 'bearer' || !token) {
    throw noAutenticado('Formato de Authorization inválido. Usa: Bearer <token>');
  }
  return token;
}

// Ruta protegida: sin token válido responde 401
export const verificarToken = asyncHandler(async (req, res, next) => {
  const token = extraerToken(req);
  if (!token) throw noAutenticado('Falta el token. Envía el encabezado Authorization: Bearer <token>');
  req.usuario = await obtenerUsuarioDesdeToken(token);
  next();
});

// Ruta pública que además reconoce al usuario si manda token (se usa en el registro).
// Sin encabezado continúa como anónimo; con un token inválido responde 401 (no se ignora en silencio).
export const verificarTokenOpcional = asyncHandler(async (req, res, next) => {
  const token = extraerToken(req);
  if (token) req.usuario = await obtenerUsuarioDesdeToken(token);
  next();
});
