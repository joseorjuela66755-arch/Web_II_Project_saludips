// tests/cache.test.js — Bloque 2: caché Redis de GET /api/medicos (60 s) e invalidación al registrar un médico
// Necesita Redis (REDIS_URL). Sin Redis estas pruebas se omiten; la API sigue funcionando (ver cache-caida.test.js).
import './helpers/entorno.js';
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { iniciarCache, estadoCache, borrar } from '../src/config/cache.js';
import { crearMedico, limpiar, loginAdmin, registrarPaciente } from './helpers/datos.js';

const hayRedis = Boolean(process.env.REDIS_URL);
let admin;
let paciente;

describe.skipIf(!hayRedis)('Caché de médicos con Redis', () => {
  beforeAll(async () => {
    iniciarCache();
    for (let i = 0; i < 30 && estadoCache() !== 'conectada'; i += 1) await new Promise((r) => setTimeout(r, 100));
    expect(estadoCache()).toBe('conectada');
    admin = await loginAdmin();
    await crearMedico(admin.token); // al menos un médico activo, aunque la base esté vacía
    paciente = await registrarPaciente();
    await borrar('saludips:medicos:activos', 'saludips:medicos:todos'); // se parte de una caché vacía
  });
  afterAll(limpiar);

  test('la primera consulta va a PostgreSQL (MISS) y la segunda sale de Redis (HIT) con los mismos datos', async () => {
    const primera = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
    expect(primera.status).toBe(200);
    expect(primera.headers['x-cache']).toBe('MISS');
    const segunda = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
    expect(segunda.headers['x-cache']).toBe('HIT');
    expect(segunda.body).toEqual(primera.body);
  });

  test('el ADMIN usa otra clave (incluye datos de contacto que el paciente no debe ver)', async () => {
    const res = await request(app).get('/api/medicos').set('Authorization', `Bearer ${admin.token}`);
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body[0]).toHaveProperty('email');
    const delPaciente = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
    expect(delPaciente.body[0]).not.toHaveProperty('email');
  });

  test('registrar un médico invalida la caché: la siguiente consulta es MISS y ya lo incluye', async () => {
    const nuevo = await crearMedico(admin.token);
    const res = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body.map((m) => m.id)).toContain(nuevo.id);
  });

  test('desactivar un médico también invalida la caché y deja de aparecer en el selector', async () => {
    const otro = await crearMedico(admin.token);
    await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`); // queda en caché con "otro"
    const desactivar = await request(app).patch(`/api/usuarios/${otro.id}/estado`).set('Authorization', `Bearer ${admin.token}`).send({ activo: false });
    expect(desactivar.status).toBe(200);
    const res = await request(app).get('/api/medicos').set('Authorization', `Bearer ${paciente.token}`);
    expect(res.headers['x-cache']).toBe('MISS');
    expect(res.body.map((m) => m.id)).not.toContain(otro.id);
  });
});
