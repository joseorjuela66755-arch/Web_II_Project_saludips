// src/routes/notificaciones.routes.js — bandeja personal y recordatorios simulados
import { Router } from 'express';
import * as controlador from '../controllers/notificaciones.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/role.middleware.js';
import { validateId } from '../middlewares/validateId.js';

const router = Router();
router.use(verificarToken);

router.get('/', controlador.mias);
router.patch('/leidas', controlador.marcarTodas);
router.patch('/:id/leida', validateId, controlador.marcarLeida);
router.get('/bitacora', autorizarRoles('ADMIN', 'ADMINISTRATIVO'), controlador.bitacora);
router.post('/recordatorios/ejecutar', autorizarRoles('ADMIN', 'ADMINISTRATIVO'), controlador.ejecutarRecordatorios);

export default router;
