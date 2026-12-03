// src/routes/auth.routes.js — Hito 3: /api/auth
import { Router } from 'express';
import * as controlador from '../controllers/auth.controller.js';
import { validate } from '../middlewares/validate.js';
import { verificarToken, verificarTokenOpcional } from '../middlewares/auth.middleware.js';
import { registerSchema, loginSchema } from '../utils/validators/auth.schema.js';

const router = Router();

router.post('/register', verificarTokenOpcional, validate(registerSchema), controlador.register);
router.post('/login', validate(loginSchema), controlador.login);
router.get('/perfil', verificarToken, controlador.perfil);

export default router;
