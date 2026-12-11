// src/routes/citas.routes.js — Semana 5, Semana 7 · Hito 3: JWT + roles
// Examenes y Factura anidados un solo nivel bajo /citas/:id, igual que en el diagrama de clases
// (Cita 1 → 0..1 Examen, Cita 1 → 0..1 Factura): son subrecursos de una cita, no recursos propios.
// Orden de la cadena: verificarToken → autorizarRoles → validateId/validateQuery/validate → (cargarCitaAutorizada) → controller
import { Router } from 'express';
import * as citas from '../controllers/citas.controller.js';
import * as examenes from '../controllers/examenes.controller.js';
import * as facturas from '../controllers/facturas.controller.js';
import * as clinico from '../controllers/clinico.controller.js';
import * as notificaciones from '../controllers/notificaciones.controller.js';
import { validate } from '../middlewares/validate.js';
import { validateQuery } from '../middlewares/validateQuery.js';
import { validateId } from '../middlewares/validateId.js';
import { verificarToken } from '../middlewares/auth.middleware.js';
import { autorizarRoles } from '../middlewares/role.middleware.js';
import { cargarCitaAutorizada } from '../middlewares/cita.middleware.js';
import { TODOS_LOS_ROLES } from '../utils/permisos.js';
import {
  citaSchema,
  citaEstadoSchema,
  citaFiltroSchema,
  citaListadoSchema,
} from '../utils/validators/cita.schema.js';
import { examenSchema } from '../utils/validators/examen.schema.js';
import { facturaSchema } from '../utils/validators/factura.schema.js';
import { historiaSchema, ordenSchema, cancelarSchema } from '../utils/validators/clinico.schema.js';

const router = Router();

router.use(verificarToken); // todas las rutas de citas exigen estar autenticado

// Consultas (cada rol ve solo lo que le corresponde; el alcance fino lo aplica el controlador)
router.get('/', autorizarRoles(...TODOS_LOS_ROLES), validateQuery(citaListadoSchema), citas.listar);
router.get('/medico/:id', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'MEDICO'), validateId, validateQuery(citaFiltroSchema), citas.listarPorMedico);
router.get('/paciente/:id', autorizarRoles(...TODOS_LOS_ROLES), validateId, validateQuery(citaFiltroSchema), citas.listarPorPaciente);
router.get('/:id', autorizarRoles(...TODOS_LOS_ROLES), validateId, cargarCitaAutorizada, citas.obtener);

// Agendar: personal o el propio paciente. Cambiar estado: personal o el médico de esa cita.
router.post('/', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'PACIENTE'), validate(citaSchema), citas.crear);
router.patch('/:id/estado', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'MEDICO'), validateId, cargarCitaAutorizada, validate(citaEstadoSchema), citas.cambiarEstado);

// Exámenes: los registra el médico de la cita (o ADMIN); los ven quienes pueden ver la cita
router.post('/:id/examenes', autorizarRoles('ADMIN', 'MEDICO'), validateId, cargarCitaAutorizada, validate(examenSchema), examenes.registrar);
router.get('/:id/examenes', autorizarRoles(...TODOS_LOS_ROLES), validateId, cargarCitaAutorizada, examenes.listarPorCita);

// Factura: la genera el personal administrativo; la ven quienes pueden ver la cita
router.post('/:id/factura', autorizarRoles('ADMIN', 'ADMINISTRATIVO'), validateId, validate(facturaSchema), facturas.generar);
router.get('/:id/factura', autorizarRoles(...TODOS_LOS_ROLES), validateId, cargarCitaAutorizada, facturas.obtener);

// Entrega final
// Cancelar: el paciente (solo las suyas, con anticipación mínima) o el personal
router.patch('/:id/cancelar', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'PACIENTE'), validateId, cargarCitaAutorizada, validate(cancelarSchema), citas.cancelar);
// Historia clínica y órdenes: las diligencia el médico de la cita (o ADMIN); el controlador verifica que sea SU cita
router.post('/:id/historia', autorizarRoles('ADMIN', 'MEDICO'), validateId, cargarCitaAutorizada, validate(historiaSchema), clinico.registrarHistoria);
router.get('/:id/historia', autorizarRoles('ADMIN', 'MEDICO', 'PACIENTE'), validateId, cargarCitaAutorizada, clinico.historiaDeCita);
router.post('/:id/ordenes', autorizarRoles('ADMIN', 'MEDICO'), validateId, cargarCitaAutorizada, validate(ordenSchema), clinico.emitirOrden);
// Simular el recordatorio por correo y SMS de esta cita
router.post('/:id/recordatorio', autorizarRoles('ADMIN', 'ADMINISTRATIVO', 'PACIENTE'), validateId, cargarCitaAutorizada, notificaciones.recordatorioDeCita);

export default router;
