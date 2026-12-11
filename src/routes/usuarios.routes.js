// src/routes/usuarios.routes.js — administración de cuentas: solo ADMIN
import { Router } from 'express';
import * as controlador from '../controllers/usuarios.controller.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.js';
import { validateId } from '../middlewares/validateId.js';
import { validateQuery } from '../middlewares/validateQuery.js';
import {
  usuarioCrearSchema, usuarioActualizarSchema, usuarioEstadoSchema, usuarioListadoSchema,
} from '../utils/validators/usuario.schema.js';

const router = Router();
router.use(verificarToken, autorizarRoles('ADMIN'));

router.get('/', validateQuery(usuarioListadoSchema), controlador.listar);
router.get('/:id', validateId, controlador.obtener);
router.post('/', validate(usuarioCrearSchema), controlador.crear);
router.put('/:id', validateId, validate(usuarioActualizarSchema), controlador.actualizar);
router.patch('/:id/estado', validateId, validate(usuarioEstadoSchema), controlador.cambiarEstado);
router.delete('/:id', validateId, controlador.eliminar);

export default router;
