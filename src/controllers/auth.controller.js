// src/controllers/auth.controller.js — traduce HTTP <-> servicio; sin reglas de negocio (Semana 16: asyncHandler)
import * as servicio from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// POST /api/auth/register → 201 con la cuenta creada (sin contraseña)
export const register = asyncHandler(async (req, res) => {
  res.status(201).json(await servicio.registrar(req.body));
});

// POST /api/auth/login → 200 con { token, tipo, expiraEn, usuario }
export const login = asyncHandler(async (req, res) => {
  res.json(await servicio.iniciarSesion(req.body));
});

// GET /api/auth/perfil → 200 con el usuario del token
export const perfil = (req, res) => {
  res.json(req.usuario);
};

// PUT /api/auth/perfil → datos de contacto actualizados
export const actualizarPerfil = asyncHandler(async (req, res) => {
  res.json(await servicio.actualizarPerfil(req.usuario, req.body));
});

// PUT /api/auth/password
export const cambiarPassword = asyncHandler(async (req, res) => {
  res.json(await servicio.cambiarPassword(req.usuario.id, req.body));
});

// POST /api/auth/olvide-password → 200 siempre con el mismo mensaje
export const olvidePassword = asyncHandler(async (req, res) => {
  const urlBase = process.env.APP_URL ?? `${req.protocol}://${req.get('host')}`;
  res.json(await servicio.solicitarRecuperacion(req.body, urlBase));
});

// POST /api/auth/restablecer-password
export const restablecerPassword = asyncHandler(async (req, res) => {
  res.json(await servicio.restablecerPassword(req.body));
});
