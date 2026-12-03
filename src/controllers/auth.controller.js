// src/controllers/auth.controller.js — traduce HTTP <-> servicio; sin reglas de negocio
import * as servicio from '../services/auth.service.js';

// POST /api/auth/register  → 201 con el usuario creado (sin contraseña)
export async function register(req, res, next) {
  try { res.status(201).json(await servicio.registrar(req.body, req.usuario)); }
  catch (error) { next(error); }
}

// POST /api/auth/login  → 200 con { token, tipo, expiraEn, usuario }
export async function login(req, res, next) {
  try { res.json(await servicio.iniciarSesion(req.body)); }
  catch (error) { next(error); }
}

// GET /api/auth/perfil  → 200 con el usuario del token (lo dejó verificarToken en req.usuario)
export async function perfil(req, res) {
  res.json(req.usuario);
}
