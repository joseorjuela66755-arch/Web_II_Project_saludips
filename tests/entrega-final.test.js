// tests/entrega-final.test.js — funcionalidades de la entrega final contra PostgreSQL real
// registro tipo EPS, olvidé mi contraseña, cancelación por el paciente, CRUD de médicos, historia clínica,
// órdenes y PDF (Core + microservicio notificaciones-pdf), recordatorios (correo/SMS simulados) y tablero.
import './helpers/entorno.js';
import { test, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { crearMedico, horarioAleatorio, limpiar, login, loginAdmin, registrarPaciente } from './helpers/datos.js';

let admin;
let medico;
let paciente;
let otroPaciente;
let cita;
let ordenId;

// La prueba de integración con el microservicio necesita sus dependencias (cd servicios/notificaciones-pdf && npm ci).
// Dentro del contenedor del Core no están (cada servicio tiene su imagen), así que ahí se omite.
const microservicioInstalado = existsSync(new URL('../servicios/notificaciones-pdf/node_modules/pdfkit', import.meta.url));

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const binario = (res, cb) => { const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => cb(null, Buffer.concat(partes))); };

beforeAll(async () => {
  admin = await loginAdmin();
  medico = await crearMedico(admin.token);
  paciente = await registrarPaciente();
  otroPaciente = await registrarPaciente();
  const res = await request(app).post('/api/citas').set(auth(paciente.token))
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, ...horarioAleatorio(), tipo: 'CONSULTA' });
  assert.equal(res.status, 201);
  cita = res.body;
});
afterAll(limpiar);

test('Registro: datos inválidos responden 400 campo por campo y el duplicado 409', async () => {
  const malo = await request(app).post('/api/auth/register').send({ tipoDocumento: 'CC', documento: '1.234', email: 'x@x.co', confirmarEmail: 'y@x.co', password: 'abc', aceptaTerminos: false });
  assert.equal(malo.status, 400);
  const campos = malo.body.detalles.map((d) => d.campo);
  for (const c of ['documento', 'nombres', 'password', 'aceptaTerminos']) assert.ok(campos.includes(c), `falta el error de ${c}`);

  const { datos } = paciente;
  const dup = await request(app).post('/api/auth/register').send(datos);
  assert.equal(dup.status, 409);
});

test('Olvidé mi contraseña: respuesta genérica, enlace de un solo uso y nueva contraseña', async () => {
  const inexistente = await request(app).post('/api/auth/olvide-password').send({ email: 'nadie@pruebas.saludips.test' });
  const real = await request(app).post('/api/auth/olvide-password').send({ tipoDocumento: 'CC', documento: paciente.datos.documento });
  assert.equal(inexistente.status, 200);
  assert.equal(real.status, 200);
  assert.equal(inexistente.body.mensaje, real.body.mensaje, 'no revela si la cuenta existe');
  assert.equal(inexistente.body.enlaceDemo, undefined);

  const token = new URL(real.body.enlaceDemo).searchParams.get('restablecer');
  const ok = await request(app).post('/api/auth/restablecer-password').send({ token, password: 'Cambiada2026x', confirmarPassword: 'Cambiada2026x' });
  assert.equal(ok.status, 200);
  const reuso = await request(app).post('/api/auth/restablecer-password').send({ token, password: 'Otra2026xx', confirmarPassword: 'Otra2026xx' });
  assert.equal(reuso.status, 400, 'el enlace es de un solo uso');
  await login({ email: paciente.email, password: 'Cambiada2026x' });
});

test('CRUD de médicos: solo el ADMIN; editar; borrar sin historial; con historial pide desactivar', async () => {
  const sinPermiso = await request(app).post('/api/medicos').set(auth(paciente.token)).send({});
  assert.equal(sinPermiso.status, 403);

  const temporal = await crearMedico(admin.token, { especialidad: 'Dermatología' });
  const editado = await request(app).put(`/api/medicos/${temporal.id}`).set(auth(admin.token)).send({ especialidad: 'Dermatología clínica' });
  assert.equal(editado.status, 200);
  assert.equal(editado.body.especialidad, 'Dermatología clínica');
  assert.equal((await request(app).delete(`/api/medicos/${temporal.id}`).set(auth(admin.token))).status, 204);

  const conCitas = await request(app).delete(`/api/medicos/${medico.id}`).set(auth(admin.token));
  assert.equal(conCitas.status, 409);
});

test('Historia clínica: la registra el médico de la cita; el administrativo no la ve; el paciente ajeno recibe 404', async () => {
  const ajeno = await crearMedico(admin.token);
  const prohibida = await request(app).post(`/api/citas/${cita.id}/historia`).set(auth(ajeno.token)).send({ motivoConsulta: 'Control', diagnostico: 'Sano' });
  assert.equal(prohibida.status, 404, 'otro médico ni siquiera ve la cita');

  const res = await request(app).post(`/api/citas/${cita.id}/historia`).set(auth(medico.token))
    .send({ motivoConsulta: 'Cefalea de 2 días', diagnostico: 'Cefalea tensional', codigoCie10: 'G44.2', presionArterial: '120/80', frecuenciaCardiaca: 72 });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const repetida = await request(app).post(`/api/citas/${cita.id}/historia`).set(auth(medico.token)).send({ motivoConsulta: 'Otra vez', diagnostico: 'Igual' });
  assert.equal(repetida.status, 409);

  const propia = await request(app).get(`/api/pacientes/${paciente.paciente.id}/historia`).set(auth(paciente.token));
  assert.equal(propia.status, 200);
  assert.equal(propia.body.historias.length, 1);
  const deOtro = await request(app).get(`/api/pacientes/${paciente.paciente.id}/historia`).set(auth(otroPaciente.token));
  assert.equal(deOtro.status, 404);
});

test('Órdenes médicas: el médico emite y el paciente la consulta; el paciente ajeno recibe 404', async () => {
  const orden = await request(app).post(`/api/citas/${cita.id}/ordenes`).set(auth(medico.token))
    .send({ tipo: 'MEDICAMENTO', items: [{ descripcion: 'Acetaminofén 500 mg', cantidad: '10', indicaciones: 'Cada 8 horas' }] });
  assert.equal(orden.status, 201, JSON.stringify(orden.body));
  assert.match(orden.body.numero, /^OM-\d{4}-\d{6}$/);
  ordenId = orden.body.id;

  const propia = await request(app).get(`/api/ordenes/${ordenId}`).set(auth(paciente.token));
  assert.equal(propia.status, 200);
  assert.equal(propia.body.medico.nombre, medico.nombre);

  const ajena = await request(app).get(`/api/ordenes/${ordenId}`).set(auth(otroPaciente.token));
  assert.equal(ajena.status, 404);
});

// Bloque 1: integración real Core ↔ microservicio notificaciones-pdf. El Core corre en un puerto efímero y el microservicio
// le pide los datos con el token del usuario, igual que dentro de Docker (sin Gateway: aquí se llama directo al 4002).
test.skipIf(!microservicioInstalado)('PDF por el microservicio: el paciente descarga su orden, el ADMIN imprime la historia y lo ajeno da 404', async () => {
  const core = http.createServer(app);
  await new Promise((r) => core.listen(0, '127.0.0.1', r));
  process.env.CORE_URL = `http://127.0.0.1:${core.address().port}`;
  const { default: servicioPdf } = await import('../servicios/notificaciones-pdf/src/app.js');
  try {
    const pdfOrden = await request(servicioPdf).get(`/pdf/ordenes/${ordenId}`).set(auth(paciente.token)).buffer(true).parse(binario);
    assert.equal(pdfOrden.status, 200);
    assert.equal(pdfOrden.headers['content-type'], 'application/pdf');
    assert.equal(pdfOrden.body.subarray(0, 5).toString(), '%PDF-');

    const pdfHistoria = await request(servicioPdf).get(`/pdf/pacientes/${paciente.paciente.id}/historia`).set(auth(admin.token)).buffer(true).parse(binario);
    assert.equal(pdfHistoria.status, 200);
    assert.equal(pdfHistoria.body.subarray(0, 5).toString(), '%PDF-');

    const ajena = await request(servicioPdf).get(`/pdf/ordenes/${ordenId}`).set(auth(otroPaciente.token));
    assert.equal(ajena.status, 404);
    assert.equal((await request(servicioPdf).get(`/pdf/ordenes/${ordenId}`)).status, 401);
  } finally {
    await new Promise((r) => core.close(r));
  }
});

test('Recordatorio: se simula por correo, SMS y app una sola vez, y llega a la bandeja del paciente', async () => {
  const otra = await request(app).post('/api/citas').set(auth(paciente.token))
    .send({ pacienteId: paciente.paciente.id, medicoId: medico.id, ...horarioAleatorio(), tipo: 'EXAMEN' });
  const r1 = await request(app).post(`/api/citas/${otra.body.id}/recordatorio`).set(auth(paciente.token));
  assert.equal(r1.status, 201);
  assert.deepEqual(r1.body.notificaciones.map((n) => n.canal).sort(), ['EMAIL', 'SISTEMA', 'SMS']);
  const r2 = await request(app).post(`/api/citas/${otra.body.id}/recordatorio`).set(auth(paciente.token));
  assert.equal(r2.body.yaEnviado, true);

  const bandeja = await request(app).get('/api/notificaciones').set(auth(paciente.token));
  assert.ok(bandeja.body.some((n) => n.tipo === 'RECORDATORIO_CITA' && n.citaId === otra.body.id));
  const sinPermiso = await request(app).post('/api/notificaciones/recordatorios/ejecutar').set(auth(paciente.token));
  assert.equal(sinPermiso.status, 403);
});

test('Cancelación: el paciente cancela su cita, no la de otro, y no dos veces', async () => {
  const nueva = await request(app).post('/api/citas').set(auth(otroPaciente.token))
    .send({ pacienteId: otroPaciente.paciente.id, medicoId: medico.id, ...horarioAleatorio(), tipo: 'CONSULTA' });
  const deOtro = await request(app).patch(`/api/citas/${nueva.body.id}/cancelar`).set(auth(paciente.token)).send({});
  assert.equal(deOtro.status, 404);

  const ok = await request(app).patch(`/api/citas/${nueva.body.id}/cancelar`).set(auth(otroPaciente.token)).send({ motivo: 'Viaje' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.estado, 'CANCELADA');
  assert.equal(ok.body.motivoCancelacion, 'Viaje');
  const otraVez = await request(app).patch(`/api/citas/${nueva.body.id}/cancelar`).set(auth(otroPaciente.token)).send({});
  assert.equal(otraVez.status, 409);
});

test('Cuenta inactiva: el ADMIN desactiva y el usuario ya no puede entrar', async () => {
  const temporal = await crearMedico(admin.token);
  const res = await request(app).patch(`/api/usuarios/${temporal.id}/estado`).set(auth(admin.token)).send({ activo: false });
  assert.equal(res.status, 200);
  const intento = await request(app).post('/api/auth/login').send({ email: temporal.email, password: temporal.password });
  assert.equal(intento.status, 403);
  const tokenViejo = await request(app).get('/api/auth/perfil').set(auth(temporal.token));
  assert.equal(tokenViejo.status, 401, 'el token emitido antes de desactivar deja de servir');
});

test('Tablero: cada rol ve su resumen', async () => {
  const a = await request(app).get('/api/tablero').set(auth(admin.token));
  assert.equal(a.status, 200);
  assert.ok('usuariosPorRol' in a.body);
  const p = await request(app).get('/api/tablero').set(auth(paciente.token));
  assert.equal(p.status, 200);
  assert.equal(p.body.usuariosPorRol, undefined);
});
