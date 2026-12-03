// prisma/seed.js — datos iniciales (Hito 3: contraseñas con hash bcrypt y cuenta de paciente). Se puede ejecutar varias veces.
// CONTRASEÑAS DE DESARROLLO: solo para probar localmente. Cámbialas si despliegas en un servidor real.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Para recibir de verdad el correo de confirmación, define SEED_PACIENTE_EMAIL en tu .env con un buzón tuyo
const EMAIL_PACIENTE = process.env.SEED_PACIENTE_EMAIL ?? 'laura@saludips.co';

async function crearOActualizarUsuario({ nombre, email, password, rol, especialidad }) {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.usuario.upsert({
    where: { email },
    update: { nombre, passwordHash, rol, especialidad: especialidad ?? null }, // re-sembrar también arregla hashes viejos ("x")
    create: { nombre, email, passwordHash, rol, especialidad },
  });
}

async function main() {
  // El orden se conserva para que los ids sigan siendo 1 (Ana), 2 (Jhonatan), 3 (Alejandro), 4 (Carlos) en una base nueva
  await crearOActualizarUsuario({ nombre: 'Dra. Ana Restrepo', email: 'ana.restrepo@saludips.co', password: 'Medico123*', rol: 'MEDICO', especialidad: 'Medicina General' });
  await crearOActualizarUsuario({ nombre: 'Jhonatan Gómez', email: 'jhonatan@saludips.co', password: 'Staff123*', rol: 'ADMINISTRATIVO' });
  await crearOActualizarUsuario({ nombre: 'Alejandro Orjuela', email: 'alejandro@saludips.co', password: 'Admin123*', rol: 'ADMIN' });
  await crearOActualizarUsuario({ nombre: 'Dr. Carlos Vélez', email: 'carlos.velez@saludips.co', password: 'Medico123*', rol: 'MEDICO', especialidad: 'Pediatría' });
  const cuentaLaura = await crearOActualizarUsuario({ nombre: 'Laura Gómez', email: 'laura@saludips.co', password: 'Paciente123*', rol: 'PACIENTE' });

  // Ficha de Laura (paciente 1) enlazada a su cuenta; Carlos Ramírez (paciente 2) queda sin cuenta a propósito
  await prisma.paciente.upsert({
    where: { documento: '1053812345' },
    update: { usuarioId: cuentaLaura.id, email: EMAIL_PACIENTE },
    create: { nombre: 'Laura Gómez', documento: '1053812345', epsNombre: 'Nueva EPS', fechaNacimiento: new Date('1994-03-12'), email: EMAIL_PACIENTE, usuarioId: cuentaLaura.id },
  });
  await prisma.paciente.upsert({
    where: { documento: '1053898765' },
    update: {},
    create: { nombre: 'Carlos Ramírez', documento: '1053898765', epsNombre: 'Sura', fechaNacimiento: new Date('1988-07-25') },
  });

  console.log('Seed aplicado. Usuarios de prueba:');
  console.log('  ADMIN           alejandro@saludips.co      Admin123*');
  console.log('  ADMINISTRATIVO  jhonatan@saludips.co       Staff123*');
  console.log('  MEDICO (id 1)   ana.restrepo@saludips.co   Medico123*');
  console.log('  MEDICO (id 4)   carlos.velez@saludips.co   Medico123*');
  console.log('  PACIENTE        laura@saludips.co          Paciente123*');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
