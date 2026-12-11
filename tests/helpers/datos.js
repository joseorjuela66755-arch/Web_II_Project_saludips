// tests/helpers/datos.js — crea los datos de cada prueba por la API (sin usuarios escritos en el código)
// Solo se necesita la cuenta ADMIN del seed: SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD (del .env o del workflow de CI).
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../../src/app.js';
import prisma from '../../src/config/database.js';
import { borrar, cerrarCache } from '../../src/config/cache.js';

// Cada archivo de pruebas corre en su propio proceso: aquí se anotan SOLO las cuentas que creó este archivo,
// para que su limpieza nunca borre las de otro archivo que se esté ejecutando al mismo tiempo.
const creados = new Set();

const sufijo = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const DOMINIO_PRUEBAS = 'pruebas.saludips.test';
const numero = (largo) => String(Math.floor(Math.random() * 10 ** largo)).padStart(largo, '1');

export async function login(credenciales) {
  const res = await request(app).post('/api/auth/login').send(credenciales);
  assert.equal(res.status, 200, `No se pudo iniciar sesión (${res.status}): ${res.body.error}. ¿Corriste "npm run seed" con SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD?`);
  return res.body;
}

export const loginAdmin = () => login({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD });

// El ADMIN registra un médico nuevo y se devuelve su sesión
export async function crearMedico(tokenAdmin, extra = {}) {
  const s = sufijo();
  const datos = {
    nombre: `Dr. Prueba ${s}`, email: `medico.${s}@${DOMINIO_PRUEBAS}`, password: 'Medico2026x',
    especialidad: 'Medicina General', registroMedico: `RM-T-${s}`, tipoDocumento: 'CC', documento: `9${numero(9)}`, ...extra,
  };
  const res = await request(app).post('/api/medicos').set('Authorization', `Bearer ${tokenAdmin}`).send(datos);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  creados.add(res.body.id);
  const sesion = await login({ email: datos.email, password: datos.password });
  return { ...res.body, token: sesion.token, password: datos.password };
}

// Registro público tipo portal EPS; devuelve la sesión del paciente (login por documento)
export async function registrarPaciente(extra = {}) {
  const s = sufijo();
  const email = `paciente.${s}@${DOMINIO_PRUEBAS}`;
  const datos = {
    tipoDocumento: 'CC', documento: `8${numero(9)}`, nombres: 'Paciente', apellidos: `Prueba ${s}`, fechaNacimiento: '1990-06-15',
    sexo: 'FEMENINO', telefono: '3001234567', email, confirmarEmail: email, password: 'Paciente2026x', confirmarPassword: 'Paciente2026x',
    aceptaTerminos: true, aceptaDatos: true, ...extra,
  };
  const res = await request(app).post('/api/auth/register').send(datos);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  creados.add(res.body.id);
  const sesion = await login({ tipoDocumento: datos.tipoDocumento, documento: datos.documento, password: datos.password });
  return { ...sesion.usuario, token: sesion.token, datos };
}

// Día futuro aleatorio (año 2090) para que las pruebas no choquen con datos de demo ni entre sí
export function horarioAleatorio() {
  const fecha = `2090-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`;
  const hora = `${String(7 + Math.floor(Math.random() * 11)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`;
  return { fecha, hora };
}

// Borra lo que creó ESTE archivo de pruebas (sus cuentas y los registros clínicos asociados)
export async function limpiar() {
  const ids = [...creados];
  const pacientes = await prisma.paciente.findMany({ where: { usuarioId: { in: ids } }, select: { id: true } });
  const pids = pacientes.map((p) => p.id);
  const filtro = { OR: [{ medicoId: { in: ids } }, { pacienteId: { in: pids } }] };
  await prisma.notificacion.deleteMany({ where: { OR: [{ usuarioId: { in: ids } }, { pacienteId: { in: pids } }] } });
  await prisma.ordenMedica.deleteMany({ where: filtro });
  await prisma.historiaClinica.deleteMany({ where: filtro });
  await prisma.cita.deleteMany({ where: filtro });
  await prisma.paciente.deleteMany({ where: { id: { in: pids } } });
  await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
  // Los médicos de prueba se borraron directo en la base: se invalida el listado en caché para que no queden "fantasmas"
  await borrar('saludips:medicos:activos', 'saludips:medicos:todos');
  await Promise.all([prisma.$disconnect(), cerrarCache()]);
}
