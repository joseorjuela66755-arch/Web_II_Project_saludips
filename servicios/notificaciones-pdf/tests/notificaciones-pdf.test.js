// tests/notificaciones-pdf.test.js — pruebas del microservicio con un Core FALSO (no necesita base de datos)
// El Core falso responde como el real: con "Bearer valido" entrega los datos; con otro token, 404 (recurso ajeno).
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import request from 'supertest';
import { paciente, historias, ordenLaboratorio, formula } from '../scripts/datos-ejemplo.mjs';

let coreFalso;
let app;
const recibidas = [];

beforeAll(async () => {
  coreFalso = http.createServer((req, res) => {
    recibidas.push({ url: req.url, auth: req.headers.authorization });
    const json = (status, cuerpo) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(cuerpo)); };
    if (req.headers.authorization !== 'Bearer valido') return json(req.headers.authorization ? 404 : 401, { error: 'No autorizado' });
    if (req.url === '/api/ordenes/7') return json(200, ordenLaboratorio);
    if (req.url === '/api/pacientes/3/historia') return json(200, { ...paciente, historias, ordenes: [ordenLaboratorio, formula] });
    if (req.url === '/api/auth/perfil') return json(200, { nombre: 'Dra. Ana María Restrepo', rol: 'MEDICO' });
    return json(404, { error: 'No encontrado' });
  });
  await new Promise((r) => coreFalso.listen(0, '127.0.0.1', r));
  process.env.NODE_ENV = 'test';
  process.env.CORE_URL = `http://127.0.0.1:${coreFalso.address().port}`;
  process.env.INTERNAL_API_KEY = 'clave-interna-de-prueba';
  process.env.SMTP_HOST = '';
  app = (await import('../src/app.js')).default;
});

afterAll(() => new Promise((r) => coreFalso.close(r)));

const binario = (res, cb) => { const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => cb(null, Buffer.concat(partes))); };

describe('PDF', () => {
  test('genera la orden médica en PDF reenviando el token al Core', async () => {
    const res = await request(app).get('/pdf/ordenes/7?descargar=1').set('Authorization', 'Bearer valido').buffer(true).parse(binario);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(`attachment; filename="${ordenLaboratorio.numero}.pdf"`);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(recibidas.at(-1)).toEqual({ url: '/api/ordenes/7', auth: 'Bearer valido' });
  });

  test('genera la historia clínica con el nombre de quien imprime', async () => {
    const res = await request(app).get('/pdf/pacientes/3/historia').set('Authorization', 'Bearer valido').buffer(true).parse(binario);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe(`inline; filename="historia_clinica_${paciente.documento}.pdf"`);
    expect(res.body.length).toBeGreaterThan(3000);
  });

  test('respeta la autorización del Core: sin token 401, recurso ajeno 404', async () => {
    expect((await request(app).get('/pdf/ordenes/7')).status).toBe(401);
    const ajena = await request(app).get('/pdf/ordenes/7').set('Authorization', 'Bearer de-otro-paciente');
    expect(ajena.status).toBe(404);
    expect(ajena.headers['content-type']).toMatch(/json/);
  });

  test('valida el id antes de llamar al Core', async () => {
    const antes = recibidas.length;
    const res = await request(app).get('/pdf/ordenes/abc').set('Authorization', 'Bearer valido');
    expect(res.status).toBe(400);
    expect(recibidas.length).toBe(antes);
  });

  test('si el Core no responde devuelve 503', async () => {
    const original = process.env.CORE_URL;
    process.env.CORE_URL = 'http://127.0.0.1:1';
    const res = await request(app).get('/pdf/ordenes/7').set('Authorization', 'Bearer valido');
    process.env.CORE_URL = original;
    expect(res.status).toBe(503);
  });
});

describe('Correo interno', () => {
  const correo = { para: 'paciente@correo.com', asunto: 'Recordatorio', titulo: 'Recordatorio de cita', parrafos: ['Hola'] };

  test('sin la clave interna responde 401', async () => {
    expect((await request(app).post('/interno/correo').send(correo)).status).toBe(401);
    expect((await request(app).post('/interno/correo').set('X-Clave-Interna', 'otra').send(correo)).status).toBe(401);
  });

  test('valida el cuerpo', async () => {
    const res = await request(app).post('/interno/correo').set('X-Clave-Interna', 'clave-interna-de-prueba').send({ para: 'no-es-correo', asunto: 'x' });
    expect(res.status).toBe(400);
  });

  test('sin SMTP responde enviado:false (el Core lo marca como SIMULADO)', async () => {
    const res = await request(app).post('/interno/correo').set('X-Clave-Interna', 'clave-interna-de-prueba').send(correo);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enviado: false, motivo: 'SMTP no configurado (falta SMTP_HOST)' });
  });
});

test('GET /salud', async () => {
  const res = await request(app).get('/salud');
  expect(res.body).toMatchObject({ ok: true, servicio: 'notificaciones-pdf' });
});
