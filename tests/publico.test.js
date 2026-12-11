// tests/publico.test.js — Semana 16: pruebas que NO necesitan base de datos
// Cubre: ruta pública (200), ruta protegida sin token (401), validación (400) y el hardening de la semana 14.
import './helpers/entorno.js';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';

test('GET /salud es público y responde 200 con { ok, entorno }', async () => {
  const res = await request(app).get('/salud');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.entorno, 'test');
});

test('POST /api/citas sin token responde 401', async () => {
  const res = await request(app)
    .post('/api/citas')
    .send({ pacienteId: 1, medicoId: 1, fecha: '2030-01-10', hora: '09:00', tipo: 'CONSULTA' });
  assert.equal(res.status, 401);
  assert.match(res.body.error, /token/i);
});

test('GET /api/citas con un token falso responde 401', async () => {
  const res = await request(app).get('/api/citas').set('Authorization', 'Bearer esto.no.es.un.jwt');
  assert.equal(res.status, 401);
});

test('POST /api/auth/login con datos inválidos responde 400 con el detalle por campo', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'no-es-un-correo', password: '' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Datos inválidos');
  const campos = res.body.detalles.map((d) => d.campo);
  assert.ok(campos.includes('email'));
  assert.ok(campos.includes('password'));
});

test('JSON mal formado responde 400 (no 500)', async () => {
  const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'JSON inválido');
});

test('Ruta inexistente responde 404 en JSON', async () => {
  const res = await request(app).get('/api/no-existe');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Ruta no encontrada');
});

test('helmet agrega los encabezados de seguridad y oculta X-Powered-By', async () => {
  const res = await request(app).get('/salud');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.ok(res.headers['content-security-policy']);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('CORS: un origen fuera de la lista blanca recibe 403', async () => {
  const res = await request(app).get('/salud').set('Origin', 'https://sitio-malicioso.com');
  assert.equal(res.status, 403);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
});

test('CORS: un origen de la lista blanca sí pasa', async () => {
  const res = await request(app).get('/salud').set('Origin', 'http://localhost:5173');
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:5173');
});

test('Swagger UI está disponible en /api-docs', async () => {
  const res = await request(app).get('/api-docs/').redirects(1);
  assert.equal(res.status, 200);
  assert.match(res.text, /swagger-ui/i);
});

test('La interfaz gráfica se sirve en /', async () => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /SaludIPS/);
});
