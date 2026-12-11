// servicios/mcp/src/server.js — Semana 13: servidor MCP de SaludIPS (transporte stdio)
// Herramientas del dominio: listar_medicos, consultar_citas, agendar_cita y cambiar_estado_cita.
// Probar:  npm run inspector   ·   Claude Desktop: ver claude_desktop_config.example.json
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { api } from './api.js';

const servidor = new McpServer({ name: 'saludips', version: '1.0.0' });

const texto = (datos) => ({ content: [{ type: 'text', text: typeof datos === 'string' ? datos : JSON.stringify(datos, null, 2) }] });
const fallo = (error) => ({ isError: true, content: [{ type: 'text', text: `No se pudo completar: ${error.message}` }] });
const ESTADOS = ['PROGRAMADA', 'ATENDIDA', 'CANCELADA', 'NO_ASISTIO'];

servidor.registerTool(
  'listar_medicos',
  {
    title: 'Listar médicos',
    description: 'Devuelve los médicos de la IPS con su id y especialidad. Úsalo antes de agendar para saber el medicoId.',
    inputSchema: {},
  },
  async () => {
    try {
      return texto(await api('/api/medicos'));
    } catch (error) {
      return fallo(error);
    }
  },
);

servidor.registerTool(
  'consultar_citas',
  {
    title: 'Consultar citas',
    description: 'Lista citas filtrando por estado, fecha, médico o paciente. Sin filtros devuelve toda la agenda visible para la cuenta.',
    inputSchema: {
      estado: z.enum(ESTADOS).optional().describe('Estado de la cita'),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Día en formato YYYY-MM-DD'),
      medicoId: z.number().int().positive().optional().describe('Id del médico'),
      pacienteId: z.number().int().positive().optional().describe('Id del paciente'),
    },
  },
  async (filtros) => {
    try {
      const params = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
      const citas = await api(`/api/citas${params.size ? `?${params}` : ''}`);
      const resumen = citas.map((c) => ({
        id: c.id, fecha: String(c.fecha).slice(0, 10), hora: c.hora, tipo: c.tipo, estado: c.estado, prioridad: c.prioridad,
        paciente: c.paciente?.nombre, medico: c.medico?.nombre,
      }));
      return texto(resumen.length ? resumen : 'No hay citas con esos filtros.');
    } catch (error) {
      return fallo(error);
    }
  },
);

servidor.registerTool(
  'agendar_cita',
  {
    title: 'Agendar cita',
    description: 'Agenda una cita. La API impide la doble reserva: si el horario está ocupado responde 409.',
    inputSchema: {
      pacienteId: z.number().int().positive().describe('Id del paciente'),
      medicoId: z.number().int().positive().describe('Id del médico (ver listar_medicos)'),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Día en formato YYYY-MM-DD'),
      hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe('Hora en formato HH:MM (24 h)'),
      tipo: z.enum(['CONSULTA', 'EXAMEN']).default('CONSULTA').describe('Tipo de cita'),
      prioridad: z.boolean().default(false).describe('true si el paciente es prioritario'),
    },
  },
  async (datos) => {
    try {
      const cita = await api('/api/citas', { method: 'POST', body: datos });
      return texto(`Cita #${cita.id} agendada: ${cita.paciente.nombre} con ${cita.medico.nombre} el ${String(cita.fecha).slice(0, 10)} a las ${cita.hora}.`);
    } catch (error) {
      return fallo(error);
    }
  },
);

servidor.registerTool(
  'cambiar_estado_cita',
  {
    title: 'Cambiar estado de una cita',
    description: 'Marca una cita como ATENDIDA, CANCELADA o NO_ASISTIO. Con NO_ASISTIO la API reasigna la siguiente cita prioritaria del médico.',
    inputSchema: {
      id: z.number().int().positive().describe('Id de la cita'),
      estado: z.enum(ESTADOS).describe('Nuevo estado'),
    },
  },
  async ({ id, estado }) => {
    try {
      const { cita, reasignada } = await api(`/api/citas/${id}/estado`, { method: 'PATCH', body: { estado } });
      const extra = reasignada ? ` La cita prioritaria #${reasignada.id} se movió a las ${reasignada.hora}.` : '';
      return texto(`Cita #${cita.id} ahora está ${cita.estado}.${extra}`);
    } catch (error) {
      return fallo(error);
    }
  },
);

await servidor.connect(new StdioServerTransport());
