// src/services/tablero.service.js — entrega final: indicadores del tablero según el rol
import prisma from '../config/database.js';

const ESTADOS = ['PROGRAMADA', 'ATENDIDA', 'CANCELADA', 'NO_ASISTIO'];

export async function resumen(usuario) {
  const alcance = usuario.rol === 'MEDICO' ? { medicoId: usuario.id } : usuario.rol === 'PACIENTE' ? { pacienteId: usuario.paciente?.id ?? -1 } : {};
  const hoy = new Date();
  const diaHoy = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()));

  const [porEstado, citasHoy, prioritarias] = await Promise.all([
    prisma.cita.groupBy({ by: ['estado'], where: alcance, _count: { _all: true } }),
    prisma.cita.count({ where: { ...alcance, fecha: diaHoy } }),
    prisma.cita.count({ where: { ...alcance, estado: 'PROGRAMADA', prioridad: true } }),
  ]);
  const estados = Object.fromEntries(ESTADOS.map((e) => [e, porEstado.find((g) => g.estado === e)?._count._all ?? 0]));
  const total = Object.values(estados).reduce((a, b) => a + b, 0);
  const datos = { estados, total, citasHoy, prioritarias, tasaInasistencia: total ? Math.round((estados.NO_ASISTIO / total) * 100) : 0 };

  if (usuario.rol === 'ADMIN' || usuario.rol === 'ADMINISTRATIVO') {
    const [usuariosPorRol, pacientes, porMedico, recordatorios] = await Promise.all([
      prisma.usuario.groupBy({ by: ['rol'], _count: { _all: true } }),
      prisma.paciente.count(),
      prisma.cita.groupBy({ by: ['medicoId'], where: { estado: 'PROGRAMADA' }, _count: { _all: true } }),
      prisma.notificacion.count({ where: { tipo: 'RECORDATORIO_CITA', canal: { in: ['EMAIL', 'SMS'] } } }),
    ]);
    const medicos = await prisma.usuario.findMany({ where: { id: { in: porMedico.map((m) => m.medicoId) } }, select: { id: true, nombre: true } });
    datos.usuariosPorRol = Object.fromEntries(usuariosPorRol.map((g) => [g.rol, g._count._all]));
    datos.pacientes = pacientes;
    datos.recordatoriosEnviados = recordatorios;
    datos.programadasPorMedico = porMedico
      .map((m) => ({ medico: medicos.find((x) => x.id === m.medicoId)?.nombre ?? `#${m.medicoId}`, programadas: m._count._all }))
      .sort((a, b) => b.programadas - a.programadas);
  }
  if (usuario.rol === 'MEDICO') {
    datos.historiasRegistradas = await prisma.historiaClinica.count({ where: { medicoId: usuario.id } });
  }
  return datos;
}
