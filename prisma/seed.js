// prisma/seed.js — datos iniciales. Se puede ejecutar varias veces (usa upsert).
// Entrega final: NO hay usuarios ni contraseñas escritos en el código.
//  · Siempre crea (o actualiza) la cuenta ADMIN con SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD y SEED_ADMIN_NOMBRE del .env.
//  · Con SEED_DEMO=true agrega datos de demostración (médicos, pacientes, citas, una historia clínica y una orden)
//    cuyas cuentas usan la contraseña SEED_DEMO_PASSWORD. En producción no se activa.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/database.js';
import { logger } from '../src/logger.js';

const requerida = (nombre) => {
  const valor = process.env[nombre];
  if (!valor) {
    logger.fatal(`Falta ${nombre} en el .env. Revisa .env.example (sección "Seed").`);
    process.exit(1);
  }
  return valor;
};

const politica = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
function validarPassword(nombre, valor) {
  if (!politica.test(valor)) {
    logger.fatal(`${nombre} debe tener 8 a 72 caracteres, con mayúscula, minúscula y número.`);
    process.exit(1);
  }
}

async function cuenta({ email, password, ...datos }) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.usuario.upsert({ where: { email }, update: { ...datos, passwordHash }, create: { email, passwordHash, ...datos } });
}

// Día futuro en formato de cita (medianoche UTC) a `dias` de hoy
const diaDentroDe = (dias) => {
  const h = new Date();
  return new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate() + dias));
};

async function datosDemo(password) {
  const medicos = await Promise.all([
    cuenta({ nombre: 'Dra. Ana María Restrepo', email: 'ana.restrepo@saludips.co', password, rol: 'MEDICO', especialidad: 'Medicina General', tipoDocumento: 'CC', documento: '30311222', telefono: '3104567890', registroMedico: 'RM-17-4521' }),
    cuenta({ nombre: 'Dr. Carlos Vélez', email: 'carlos.velez@saludips.co', password, rol: 'MEDICO', especialidad: 'Pediatría', tipoDocumento: 'CC', documento: '75088123', telefono: '3157778899', registroMedico: 'RM-17-3310' }),
    cuenta({ nombre: 'Dra. Sofía Henao', email: 'sofia.henao@saludips.co', password, rol: 'MEDICO', especialidad: 'Medicina Interna', tipoDocumento: 'CC', documento: '24334556', telefono: '3001234567', registroMedico: 'RM-17-5876' }),
  ]);
  await cuenta({ nombre: 'Personal de Admisiones', email: 'admisiones@saludips.co', password, rol: 'ADMINISTRATIVO', tipoDocumento: 'CC', documento: '1053700100', telefono: '3123334455' });

  const pacientes = [];
  for (const p of [
    { nombre: 'Laura Gómez Ríos', email: 'laura.gomez@correo.com', documento: '1053812345', fechaNacimiento: new Date('1994-03-12'), sexo: 'FEMENINO', telefono: '3205551234', epsNombre: 'Nueva EPS', direccion: 'Calle 65 # 23-10', ciudad: 'Manizales' },
    { nombre: 'Andrés Felipe Ramírez', email: 'andres.ramirez@correo.com', documento: '1053898765', fechaNacimiento: new Date('1988-07-25'), sexo: 'MASCULINO', telefono: '3116667788', epsNombre: 'Sura', direccion: 'Carrera 23 # 70-15', ciudad: 'Manizales' },
  ]) {
    const usuario = await cuenta({ nombre: p.nombre, email: p.email, password, rol: 'PACIENTE', tipoDocumento: 'CC', documento: p.documento, telefono: p.telefono });
    const { nombre, documento, fechaNacimiento, sexo, telefono, epsNombre, direccion, ciudad, email } = p;
    pacientes.push(await prisma.paciente.upsert({
      where: { documento },
      update: { usuarioId: usuario.id, nombre, email, telefono, sexo, direccion, ciudad, epsNombre },
      create: { nombre, documento, tipoDocumento: 'CC', fechaNacimiento, sexo, telefono, epsNombre, direccion, ciudad, email, usuarioId: usuario.id },
    }));
  }

  // Citas: una atendida (con historia y orden), una mañana (para el recordatorio) y una la próxima semana
  const [ana, carlos] = medicos;
  const [laura, andres] = pacientes;
  const yaHay = await prisma.cita.count({ where: { pacienteId: laura.id } });
  if (yaHay === 0) {
    const atendida = await prisma.cita.create({ data: { pacienteId: laura.id, medicoId: ana.id, fecha: diaDentroDe(-7), hora: '09:00', tipo: 'CONSULTA', estado: 'ATENDIDA' } });
    await prisma.cita.create({ data: { pacienteId: laura.id, medicoId: ana.id, fecha: diaDentroDe(1), hora: '10:30', tipo: 'CONSULTA' } });
    await prisma.cita.create({ data: { pacienteId: andres.id, medicoId: carlos.id, fecha: diaDentroDe(7), hora: '15:00', tipo: 'EXAMEN', prioridad: true } });
    const historia = await prisma.historiaClinica.create({
      data: {
        pacienteId: laura.id, medicoId: ana.id, citaId: atendida.id, fecha: diaDentroDe(-7),
        motivoConsulta: 'Dolor de garganta y fiebre de 3 días de evolución.',
        enfermedadActual: 'Odinofagia progresiva, fiebre no cuantificada, malestar general. Niega dificultad respiratoria.',
        antecedentes: 'Alergia a la penicilina. Sin antecedentes quirúrgicos. No fuma.',
        presionArterial: '118/76', frecuenciaCardiaca: 88, temperatura: 38.2, pesoKg: 61, tallaCm: 165,
        examenFisico: 'Faringe hiperémica con hipertrofia amigdalina grado II, sin exudados. Adenopatías cervicales dolorosas.',
        diagnostico: 'Faringoamigdalitis aguda', codigoCie10: 'J03.9',
        planTratamiento: 'Manejo sintomático, hidratación, reposo 2 días. Control si persiste la fiebre por más de 72 horas.',
      },
    });
    await prisma.ordenMedica.create({
      data: {
        numero: `OM-${new Date().getFullYear()}-DEMO01`, tipo: 'MEDICAMENTO', pacienteId: laura.id, medicoId: ana.id, citaId: atendida.id, historiaId: historia.id,
        items: [
          { descripcion: 'Acetaminofén 500 mg tableta', cantidad: '20 tabletas', indicaciones: '1 tableta cada 6 horas si hay fiebre o dolor, por 5 días' },
          { descripcion: 'Ibuprofeno 400 mg tableta', cantidad: '10 tabletas', indicaciones: '1 tableta cada 8 horas con alimentos, por 3 días' },
        ],
        observaciones: 'Paciente alérgica a la penicilina: NO administrar betalactámicos.',
      },
    });
  }
  logger.info(`Datos de demostración listos: ${medicos.length} médicos, 1 administrativo y ${pacientes.length} pacientes (contraseña: SEED_DEMO_PASSWORD).`);
}

async function main() {
  const email = requerida('SEED_ADMIN_EMAIL').toLowerCase();
  const password = requerida('SEED_ADMIN_PASSWORD');
  validarPassword('SEED_ADMIN_PASSWORD', password);
  await cuenta({ nombre: process.env.SEED_ADMIN_NOMBRE ?? 'Administrador SaludIPS', email, password, rol: 'ADMIN', activo: true });
  logger.info(`Cuenta ADMIN lista: ${email}`);

  if (process.env.SEED_DEMO === 'true') {
    if (process.env.NODE_ENV === 'production') {
      logger.warn('SEED_DEMO se ignora en producción.');
    } else {
      const demo = requerida('SEED_DEMO_PASSWORD');
      validarPassword('SEED_DEMO_PASSWORD', demo);
      await datosDemo(demo);
    }
  }
}

main()
  .catch((e) => { logger.error({ err: e }, 'Falló el seed'); process.exit(1); })
  .finally(() => prisma.$disconnect());
