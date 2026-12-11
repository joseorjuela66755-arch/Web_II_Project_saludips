// src/routes/pacientes.routes.js — Semana 5 · Hito 3: JWT + roles
// Orden de la cadena: verificarToken → autorizarRoles → validateId/validate → controller
import { Router } from 'express';
import * as controlador from '../controllers/pacientes.controller.js';
import { validate } from '../middlewares/validate.js';
import { validateId } from '../middlewares/validateId.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/role.middleware.js';
import { pacienteSchema, pacienteActualizarSchema } from '../utils/validators/paciente.schema.js';
import * as clinico from '../controllers/clinico.controller.js';

const router = Router();

router.use(verificarToken); // todas las rutas de pacientes exigen estar autenticado

router.get('/', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'MEDICO'), controlador.listar);
// Entrega final: historia clínica (médicos, ADMIN y el propio paciente; ADMINISTRATIVO no) y órdenes
router.get('/:id/historia', autorizarRoles('ADMIN', 'MEDICO', 'PACIENTE'), validateId, clinico.historiaPaciente);
router.get('/:id/ordenes', autorizarRoles('ADMIN', 'MEDICO', 'PACIENTE'), validateId, clinico.ordenesPaciente);
router.get('/:id', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'MEDICO', 'PACIENTE'), validateId, controlador.obtener);
router.post('/', autorizarRoles('ADMIN', 'ADMINISTRATIVO'), validate(pacienteSchema), controlador.crear);
router.put('/:id', autorizarRoles('ADMIN', 'ADMINISTRATIVO'), validateId, validate(pacienteActualizarSchema), controlador.actualizar);
router.delete('/:id', autorizarRoles('ADMIN'), validateId, controlador.eliminar); // solo ADMIN elimina

export default router;
