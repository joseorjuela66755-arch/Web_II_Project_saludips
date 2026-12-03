// src/middlewares/auth.middleware.js — Hito 3: verificación del token JWT
// Deja el usuario autenticado en req.usuario: { id, nombre, email, rol, especialidad, paciente }
import { obtenerUsuarioDesdeToken } from '../services/auth.service.js';
import { noAutenticado } from '../utils/errors.js';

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
export async function verificarToken(req, res, next) {
  try {
    const token = extraerToken(req);
    if (!token) throw noAutenticado('Falta el token. Envía el encabezado Authorization: Bearer <token>');
    req.usuario = await obtenerUsuarioDesdeToken(token);
    next();
  } catch (error) {
    next(error);
  }
}

// Ruta pública que además reconoce al usuario si manda token (se usa en el registro).
// Sin encabezado continúa como anónimo; con un token inválido responde 401 (no se ignora en silencio).
export async function verificarTokenOpcional(req, res, next) {
  try {
    const token = extraerToken(req);
    if (token) req.usuario = await obtenerUsuarioDesdeToken(token);
    next();
  } catch (error) {
    next(error);
  }
}
