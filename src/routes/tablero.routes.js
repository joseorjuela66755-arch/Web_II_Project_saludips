// src/routes/tablero.routes.js — indicadores del tablero (cada rol ve su alcance)
import { Router } from 'express';
import { obtener } from '../controllers/tablero.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';

const router = Router();
router.get('/', verificarToken, obtener);
export default router;
