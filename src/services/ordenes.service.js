// src/services/ordenes.service.js — entrega final: órdenes médicas (fórmula, laboratorio, imágenes, remisión, incapacidad)
import prisma from '../config/database.js';
import { datosInvalidos, noEncontrado } from '../utils/errors.js';
import * as notificaciones from './notificaciones.service.js';
import { logger } from '../logger.js';

import { nombreTipoOrden } from '../utils/ordenes.js';

const incluirCompleta = {
  paciente: { select: { id: true, nombre: true, tipoDocumento: true, documento: true, fechaNacimiento: true, sexo: true, epsNombre: true, telefono: true, direccion: true, ciudad: true } },
  medico: { select: { id: true, nombre: true, especialidad: true, registroMedico: true } },
  historia: { select: { id: true, diagnostico: true, codigoCie10: true } },
};

// Emitida por el médico de la cita (o ADMIN). El número consecutivo se arma con el id: OM-2026-000123.
export async function emitir(cita, datos) {
  if (cita.estado === 'CANCELADA') throw datosInvalidos('No se pueden emitir órdenes para una cita cancelada');
  const historia = await prisma.historiaClinica.findUnique({ where: { citaId: cita.id }, select: { id: true } });

  const orden = await prisma.$transaction(async (tx) => {
    const temporal = await tx.ordenMedica.create({
      data: {
        numero: `TMP-${cita.id}-${Date.now()}`,
        tipo: datos.tipo, items: datos.items, observaciones: datos.observaciones, vigenciaDias: datos.vigenciaDias,
        pacienteId: cita.pacienteId, medicoId: cita.medicoId, citaId: cita.id, historiaId: historia?.id ?? null,
      },
    });
    return tx.ordenMedica.update({
      where: { id: temporal.id },
      data: { numero: `OM-${new Date().getFullYear()}-${String(temporal.id).padStart(6, '0')}` },
      include: incluirCompleta,
    });
  });

  notificaciones
    .crear({
      tipo: 'ORDEN_EMITIDA', canal: 'SISTEMA', pacienteId: cita.pacienteId,
      titulo: `Nueva ${nombreTipoOrden(orden.tipo).toLowerCase()} (${orden.numero})`,
      mensaje: `${orden.medico.nombre} emitió una ${nombreTipoOrden(orden.tipo).toLowerCase()}. Puedes descargarla en PDF desde "Mis órdenes médicas".`,
    })
    .catch((error) => logger.error({ err: error }, 'No se pudo notificar la orden'));
  return orden;
}

export async function obtener(id) {
  const orden = await prisma.ordenMedica.findUnique({ where: { id }, include: incluirCompleta });
  if (!orden) throw noEncontrado('Orden médica no encontrada');
  return orden;
}

export async function listarPorPaciente(pacienteId) {
  return prisma.ordenMedica.findMany({ where: { pacienteId }, orderBy: { fecha: 'desc' }, include: incluirCompleta });
}
