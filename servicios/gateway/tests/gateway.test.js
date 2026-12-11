// tests/gateway.test.js — el gateway enruta a cada servicio, conserva el Host, agrega X-Forwarded-For y reenvía WebSockets
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import request from 'supertest';
import { Server } from 'socket.io';
import { io as clienteIo } from 'socket.io-client';
import { crearGateway } from '../src/app.js';

process.env.NODE_ENV = 'test';

// Servicio falso que responde quién es y qué cabeceras recibió
function servicioFalso(nombre) {
  return http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ servicio: nombre, url: req.url, host: req.headers.host, xff: req.headers['x-forwarded-for'] ?? null, requestId: req.headers['x-request-id'] }));
  });
}
const escuchar = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));

let core;
let pdf;
let gateway;
let urlGateway;
let ioCore;

beforeAll(async () => {
  core = servicioFalso('core');
  ioCore = new Server(core);
  ioCore.on('connection', (s) => s.emit('hola', 'desde el core'));
  pdf = servicioFalso('notificaciones-pdf');
  const [coreUrl, pdfUrl] = await Promise.all([escuchar(core), escuchar(pdf)]);
  const { app, proxyCore } = crearGateway({ coreUrl, pdfUrl });
  gateway = http.createServer(app);
  gateway.on('upgrade', (req, socket, head) => proxyCore.upgrade(req, socket, head));
  urlGateway = await escuchar(gateway);
});

afterAll(async () => {
  ioCore.close();
  await Promise.all([pdf, gateway].map((s) => new Promise((r) => s.close(r))));
});

describe('enrutamiento', () => {
  test('/api va al Core conservando ruta y Host, con X-Forwarded-For e id de petición', async () => {
    const res = await request(gateway).get('/api/medicos?activos=1').set('Host', 'saludips.local:4000');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ servicio: 'core', url: '/api/medicos?activos=1', host: 'saludips.local:4000' });
    expect(res.body.xff).toMatch(/127\.0\.0\.1/);
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  test('/pdf va al microservicio de notificaciones y PDF', async () => {
    const res = await request(gateway).get('/pdf/ordenes/5');
    expect(res.body).toMatchObject({ servicio: 'notificaciones-pdf', url: '/pdf/ordenes/5' });
  });

  test('la interfaz web y /api-docs van al Core', async () => {
    expect((await request(gateway).get('/')).body.servicio).toBe('core');
    expect((await request(gateway).get('/api-docs/')).body.servicio).toBe('core');
  });

  test('/interno del microservicio NO es accesible desde afuera (va al Core, que responde 404)', async () => {
    const res = await request(gateway).post('/interno/correo');
    expect(res.body.servicio).toBe('core');
  });

  test('Socket.IO (WebSocket) atraviesa el gateway', async () => {
    const socket = clienteIo(urlGateway, { transports: ['websocket'], reconnection: false });
    const mensaje = await new Promise((resolve, reject) => {
      socket.on('hola', resolve);
      socket.on('connect_error', reject);
      setTimeout(() => reject(new Error('sin respuesta')), 3000);
    });
    socket.close();
    expect(mensaje).toBe('desde el core');
  });
});

describe('fallos', () => {
  test('/gateway/salud informa el estado de cada servicio', async () => {
    const res = await request(gateway).get('/gateway/salud');
    // Los servicios falsos responden 200 a /salud
    expect(res.body).toMatchObject({ gateway: 'ok', servicios: { core: 'ok', 'notificaciones-pdf': 'ok' } });
  });

  test('si un servicio está caído responde 502 en JSON', async () => {
    const { app } = crearGateway({ coreUrl: 'http://127.0.0.1:1', pdfUrl: 'http://127.0.0.1:1' });
    const res = await request(app).get('/pdf/ordenes/1');
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/no está disponible/);
    const salud = await request(app).get('/gateway/salud');
    expect(salud.status).toBe(503);
  });
});
