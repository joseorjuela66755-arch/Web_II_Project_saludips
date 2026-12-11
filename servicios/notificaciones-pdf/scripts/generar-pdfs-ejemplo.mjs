// scripts/generar-pdfs-ejemplo.mjs — genera PDFs de ejemplo (orden médica, fórmula e historia clínica) SIN base de datos.
// Uso: npm run ejemplos (aquí) o npm run pdf:ejemplos (raíz) → docs/ejemplos/*.pdf en la raíz del repositorio.
// Usa exactamente las mismas plantillas que el microservicio (src/pdf/plantillas.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { finished } from 'node:stream/promises';
import { generarHistoriaPdf, generarOrdenPdf } from '../src/pdf/plantillas.js';
import { paciente, historias, ordenLaboratorio, formula } from './datos-ejemplo.mjs';

const salida = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'ejemplos');
fs.mkdirSync(salida, { recursive: true });

async function escribir(nombre, generar) {
  const archivo = fs.createWriteStream(path.join(salida, nombre));
  generar(archivo);
  await finished(archivo);
  return nombre;
}

const creados = await Promise.all([
  escribir('historia-clinica-ejemplo.pdf', (s) => generarHistoriaPdf({ ...paciente, historias, ordenes: [ordenLaboratorio, formula] }, s, { impresoPor: 'Dra. Ana María Restrepo (MEDICO)' })),
  escribir('orden-medica-laboratorio-ejemplo.pdf', (s) => generarOrdenPdf(ordenLaboratorio, s)),
  escribir('formula-medica-ejemplo.pdf', (s) => generarOrdenPdf(formula, s)),
]);
process.stdout.write(`PDFs generados en docs/ejemplos/: ${creados.join(', ')}\n`);
