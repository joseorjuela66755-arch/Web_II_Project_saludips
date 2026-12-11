// src/routes/ordenes.routes.js — consultar una orden médica (médico, ADMIN o el paciente dueño). El PDF: GET /pdf/ordenes/:id (microservicio)
import { Router } from 'express';
import * as clinico from '../controllers/clinico.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(verificarToken);

router.get('/:id', validateId, clinico.obtenerOrden);

export default router;
