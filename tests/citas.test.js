// tests/citas.test.js — Semana 16: flujo completo contra PostgreSQL real (requiere migraciones + seed del ADMIN)
// registro → login → validación 400 → crear cita 201 → verificar → camino triste 409 sin cambios → recurso ajeno 404
import './helpers/entorno.js';
import { test, beforeAll, afterAll } from 'vitest';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/config/database.js';
import { crearMedico, horarioAleatorio, limpiar, loginAdmin, registrarPaciente } from './helpers/datos.js';

let admin;
let medico;
let otroMedico;
let paciente;
let citaId;
const { fecha, hora } = horarioAleatorio();

beforeAll(async () => {
  admin = await loginAdmin();
  medico = await crearMedico(admin.token);
  otroMedico = await crearMedico(admin.token, { especialidad: 'Pediatría' });
  paciente = await registrarPaciente();
});
afterAll(limpiar);

test('POST /api/citas con hora inválida responde 400', async () => {
  const res = await request(app).post('/api/citas').set('Authorization', `Bearer ${admin.token}`)
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, fecha, hora: '25:99', tipo: 'CONSULTA' });
  assert.equal(res.status, 400);
  assert.ok(res.body.detalles.some((d) => d.campo === 'hora'));
});

test('No se puede agendar en el pasado (400)', async () => {
  const res = await request(app).post('/api/citas').set('Authorization', `Bearer ${paciente.token}`)
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, fecha: '2020-01-10', hora: '09:00', tipo: 'CONSULTA' });
  assert.equal(res.status, 400);
});

test('Flujo completo: el paciente agenda → la cita existe y aparece en su listado', async () => {
  const creada = await request(app).post('/api/citas').set('Authorization', `Bearer ${paciente.token}`)
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, fecha, hora, tipo: 'CONSULTA' });
  assert.equal(creada.status, 201, JSON.stringify(creada.body));
  assert.equal(creada.body.estado, 'PROGRAMADA');
  assert.equal(creada.body.medico.passwordHash, undefined, 'nunca se expone passwordHash');
  citaId = creada.body.id;

  const detalle = await request(app).get(`/api/citas/${citaId}`).set('Authorization', `Bearer ${admin.token}`);
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body.hora, hora);

  const suyas = await request(app).get(`/api/citas?fecha=${fecha}`).set('Authorization', `Bearer ${paciente.token}`);
  assert.ok(suyas.body.some((c) => c.id === citaId));
});

test('Camino triste: el mismo horario otra vez responde 409 y la base no cambia', async () => {
  const antes = await prisma.cita.count();
  const res = await request(app).post('/api/citas').set('Authorization', `Bearer ${admin.token}`)
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, fecha, hora, tipo: 'CONSULTA' });
  assert.equal(res.status, 409);
  assert.equal(await prisma.cita.count(), antes);
});

test('Recurso ajeno: otro médico pide la cita y recibe 404 (no revela que existe)', async () => {
  const res = await request(app).get(`/api/citas/${citaId}`).set('Authorization', `Bearer ${otroMedico.token}`);
  assert.equal(res.status, 404);
});

test('Rol sin permiso: un MEDICO no puede agendar (403)', async () => {
  const res = await request(app).post('/api/citas').set('Authorization', `Bearer ${medico.token}`)
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, ...horarioAleatorio(), tipo: 'CONSULTA' });
  assert.equal(res.status, 403);
});
