// tests/cache-caida.test.js — Bloque 2: si Redis falla, la API sigue respondiendo consultando PostgreSQL
import './helpers/entorno.js';
import './helpers/redis-caido.js';
import { test, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { iniciarCache, estadoCache } from '../src/config/cache.js';
import { limpiar, registrarPaciente } from './helpers/datos.js';

let paciente;

beforeAll(async () => {
  iniciarCache(); // intenta conectarse a un Redis que no existe
  paciente = await registrarPaciente();
});
afterAll(limpiar);

test('con Redis caído GET /api/medicos responde 200 desde PostgreSQL (X-Cache: OFF) y rápido', async () => {
  const inicio = Date.now();
  const res = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
  expect(res.status).toBe(200);
  expect(Array.isArray(res.body)).toBe(true);
  expect(res.headers['x-cache']).toBe('OFF');
  expect(Date.now() - inicio).toBeLessThan(2000);
  expect(estadoCache()).toBe('caida');
});

test('/salud informa que la caché está caída sin dejar de responder', async () => {
  const res = await request(app).get('/salud');
  expect(res.body).toMatchObject({ ok: true, cache: 'caida' });
});
