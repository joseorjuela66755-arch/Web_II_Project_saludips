// src/routes/medicos.routes.js — GET para cualquier usuario autenticado (selector al agendar) · CRUD solo ADMIN
import { Router } from 'express';
import * as controlador from '../controllers/medicos.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.js';
import { validateId } from '../middlewares/validateId.js';
import { medicoCrearSchema, medicoActualizarSchema } from '../utils/validators/usuario.schema.js';

const router = Router();
router.use(verificarToken);

router.get('/', controlador.listar);
router.post('/', autorizarRoles('ADMIN'), validate(medicoCrearSchema), controlador.crear);
router.put('/:id', autorizarRoles('ADMIN'), validateId, validate(medicoActualizarSchema), controlador.actualizar);
router.delete('/:id', autorizarRoles('ADMIN'), validateId, controlador.eliminar);

export default router;
