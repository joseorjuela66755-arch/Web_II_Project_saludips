// tests/requisitos.test.js — Bloque 4: las tres pruebas mínimas pedidas para la entrega
//   1) Login exitoso → 200 con token   2) Ruta protegida sin token → 401   3) Flujo completo: crear una cita y verificar que se guardó
// Contra PostgreSQL real (requiere migraciones + seed del ADMIN). Los datos se crean por la API y se borran al final.
import './helpers/entorno.js';
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import prisma from '../src/config/database.js';
import { crearMedico, horarioAleatorio, limpiar, loginAdmin, registrarPaciente } from './helpers/datos.js';

let admin;
let medico;
let paciente;

beforeAll(async () => {
  admin = await loginAdmin();
  medico = await crearMedico(admin.token);
  paciente = await registrarPaciente();
});
afterAll(limpiar);

describe('Requisitos de la entrega final', () => {
  test('1) Login exitoso responde 200 con un JWT y los datos del usuario (sin la contraseña)', async () => {
    const res = await request(app).post('/api/auth/login')
      .send({ tipoDocumento: paciente.datos.tipoDocumento, documento: paciente.datos.documento, password: paciente.datos.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/); // header.payload.firma
    expect(res.body.usuario).toMatchObject({ rol: 'PACIENTE', email: paciente.datos.email });
    expect(res.body.usuario).not.toHaveProperty('passwordHash');
  });

  test('2) Ruta protegida sin token responde 401', async () => {
    const res = await request(app).get('/api/citas');
    expect(res.status).toBe(401);
    expect(res.body.error).toBeTruthy();
  });

  test('3) Flujo completo: el paciente agenda una cita y queda guardada en PostgreSQL', async () => {
    const { fecha, hora } = horarioAleatorio();
    const creada = await request(app).post('/api/citas').set('Authorization', `Bearer ${paciente.token}`)
      .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, fecha, hora, tipo: 'CONSULTA' });
    expect(creada.status).toBe(201);
    expect(creada.body).toMatchObject({ estado: 'PROGRAMADA', hora });

    // Verificación directa en la base de datos (no solo en la respuesta HTTP)
    const enBase = await prisma.cita.findUnique({ where: { id: creada.body.id } });
    expect(enBase).not.toBeNull();
    expect(enBase).toMatchObject({ pacienteId: paciente.paciente.id, medicoId: medico.id, hora, estado: 'PROGRAMADA' });
    expect(enBase.fecha.toISOString().slice(0, 10)).toBe(fecha);

    // Y la API la devuelve en el listado del paciente
    const listado = await request(app).get('/api/citas').set('Authorization', `Bearer ${paciente.token}`);
    expect(listado.status).toBe(200);
    expect(listado.body.map((c) => c.id)).toContain(creada.body.id);
  });
});
