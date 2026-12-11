// src/routes/auth.routes.js — Hito 3: /api/auth · Semana 14: rate limit en login, registro y recuperación
import { Router } from 'express';
import * as controlador from '../controllers/auth.controller.js';
import { validate } from '../middlewares/validate.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { limiteLogin, limiteRecuperacion, limiteRegistro } from '../middlewares/rateLimit.js';
import {
  registerSchema, loginSchema, olvideSchema, restablecerSchema, perfilSchema, cambiarPasswordSchema,
} from '../utils/validators/auth.schema.js';

const router = Router();

// Públicas (el limitador va primero: corta la fuerza bruta antes de gastar CPU en bcrypt o en la base)
router.post('/register', limiteRegistro, validate(registerSchema), controlador.register);
router.post('/login', limiteLogin, validate(loginSchema), controlador.login);
router.post('/olvide-password', limiteRecuperacion, validate(olvideSchema), controlador.olvidePassword);
router.post('/restablecer-password', limiteRecuperacion, validate(restablecerSchema), controlador.restablecerPassword);

// Con sesión
router.get('/perfil', verificarToken, controlador.perfil);
router.put('/perfil', verificarToken, validate(perfilSchema), controlador.actualizarPerfil);
router.put('/password', verificarToken, validate(cambiarPasswordSchema), controlador.cambiarPassword);

export default router;
