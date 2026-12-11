// servicios/notificaciones-pdf/src/pdf/plantillas.js — historia clínica y órdenes médicas en PDF (pdfkit)
// Movido desde el Core (src/services/pdf.service.js). Las funciones reciben un stream de salida (respuesta HTTP o archivo).
import PDFDocument from 'pdfkit';
import { ahoraColombiaTexto, diaTexto, edad, fechaLarga } from '../utils/fechas.js';
import { nombreTipoOrden } from '../utils/ordenes.js';

const AZUL = '#0b4f9c';
const VERDE = '#12a37f';
const GRIS = '#5b6b78';
const LINEA = '#d9e2ea';
const IPS = {
  nombre: process.env.IPS_NOMBRE ?? 'SaludIPS — Centro Médico',
  nit: process.env.IPS_NIT ?? 'NIT 900.000.000-0',
  direccion: process.env.IPS_DIRECCION ?? 'Manizales, Caldas · Colombia',
  telefono: process.env.IPS_TELEFONO ?? 'Línea de atención (606) 000 0000',
};
const SEXO = { FEMENINO: 'Femenino', MASCULINO: 'Masculino', OTRO: 'Otro' };

function nuevoDocumento(titulo, autor) {
  return new PDFDocument({ size: 'LETTER', margins: { top: 50, bottom: 60, left: 50, right: 50 }, bufferPages: true, info: { Title: titulo, Author: autor ?? IPS.nombre, Creator: 'SaludIPS' } });
}

// Encabezado con el logo vectorial (cruz médica) y los datos de la IPS
function encabezado(doc, titulo, subtitulo) {
  const x = doc.page.margins.left;
  doc.save();
  doc.roundedRect(x, 42, 38, 38, 8).fill(AZUL);
  doc.rect(x + 15, 50, 8, 22).fill('#ffffff');
  doc.rect(x + 8, 57, 22, 8).fill('#ffffff');
  doc.restore();
  doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(15).text(IPS.nombre, x + 48, 44);
  doc.fillColor(GRIS).font('Helvetica').fontSize(8.5).text(`${IPS.nit} · ${IPS.direccion} · ${IPS.telefono}`, x + 48, 63);
  doc.moveTo(x, 92).lineTo(doc.page.width - doc.page.margins.right, 92).lineWidth(2).strokeColor(VERDE).stroke();
  doc.fillColor('#1d2b36').font('Helvetica-Bold').fontSize(14).text(titulo, x, 104);
  if (subtitulo) doc.fillColor(GRIS).font('Helvetica').fontSize(9).text(subtitulo, x, 122);
  doc.y = 142;
  doc.fillColor('#1d2b36');
}

function tituloSeccion(doc, texto) {
  asegurarEspacio(doc, 40);
  const x = doc.page.margins.left;
  const ancho = doc.page.width - x - doc.page.margins.right;
  doc.moveDown(0.6);
  doc.rect(x, doc.y, ancho, 18).fill('#eaf2fb');
  doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(10).text(texto.toUpperCase(), x + 6, doc.y + 5);
  doc.moveDown(0.6);
  doc.x = x;
  doc.fillColor('#1d2b36').font('Helvetica').fontSize(10);
}

function asegurarEspacio(doc, alto) {
  if (doc.y + alto > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

// Tabla de dos columnas etiqueta/valor en filas de dos pares
function datosEnRejilla(doc, pares) {
  const x = doc.page.margins.left;
  const ancho = doc.page.width - x - doc.page.margins.right;
  const col = ancho / 2;
  for (let i = 0; i < pares.length; i += 2) {
    asegurarEspacio(doc, 26);
    const y = doc.y;
    [pares[i], pares[i + 1]].forEach((par, j) => {
      if (!par) return;
      doc.font('Helvetica-Bold').fontSize(8).fillColor(GRIS).text(par[0].toUpperCase(), x + j * col, y, { width: col - 10 });
      doc.font('Helvetica').fontSize(10).fillColor('#1d2b36').text(par[1] || '—', x + j * col, y + 10, { width: col - 10 });
    });
    doc.y = y + 28;
  }
}

function campo(doc, etiqueta, valor) {
  if (!valor && valor !== 0) return;
  asegurarEspacio(doc, 30);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(AZUL).text(etiqueta);
  doc.font('Helvetica').fontSize(10).fillColor('#1d2b36').text(String(valor), { align: 'justify' });
  doc.moveDown(0.4);
}

function firma(doc, medico) {
  asegurarEspacio(doc, 80);
  doc.moveDown(2);
  const x = doc.page.margins.left;
  doc.moveTo(x, doc.y).lineTo(x + 220, doc.y).lineWidth(0.8).strokeColor('#1d2b36').stroke();
  doc.moveDown(0.3);
  doc.font('Helvetica-Bold').fontSize(10).text(medico.nombre, x);
  doc.font('Helvetica').fontSize(9).fillColor(GRIS).text(`${medico.especialidad ?? 'Médico'}${medico.registroMedico ? ` · Registro médico ${medico.registroMedico}` : ''}`, x);
  doc.fillColor('#1d2b36');
}

// Pie con numeración y aviso de confidencialidad en todas las páginas
function pies(doc, leyenda) {
  const rango = doc.bufferedPageRange();
  for (let i = rango.start; i < rango.start + rango.count; i += 1) {
    doc.switchToPage(i);
    const y = doc.page.height - 42;
    const x = doc.page.margins.left;
    const ancho = doc.page.width - x - doc.page.margins.right;
    const margenInferior = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // escribir dentro del margen sin crear páginas nuevas
    doc.moveTo(x, y - 6).lineTo(x + ancho, y - 6).lineWidth(0.5).strokeColor(LINEA).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(GRIS)
      .text(leyenda, x, y, { width: ancho - 80, lineBreak: false })
      .text(`Página ${i + 1} de ${rango.count}`, x + ancho - 80, y, { width: 80, align: 'right', lineBreak: false });
    doc.page.margins.bottom = margenInferior;
  }
}

function datosPaciente(doc, p) {
  datosEnRejilla(doc, [
    ['Paciente', p.nombre],
    ['Documento', `${p.tipoDocumento ?? 'CC'} ${p.documento}`],
    ['Fecha de nacimiento', p.fechaNacimiento ? `${diaTexto(p.fechaNacimiento)} (${edad(p.fechaNacimiento)} años)` : '—'],
    ['Sexo', SEXO[p.sexo] ?? '—'],
    ['EPS / aseguradora', p.epsNombre ?? 'Particular'],
    ['Teléfono', p.telefono ?? '—'],
    ['Dirección', [p.direccion, p.ciudad].filter(Boolean).join(', ') || '—'],
    ['Fecha de impresión', ahoraColombiaTexto()],
  ]);
}

// ---------- Historia clínica ----------
export function generarHistoriaPdf(paciente, salida, { impresoPor } = {}) {
  const doc = nuevoDocumento(`Historia clínica — ${paciente.nombre}`);
  doc.pipe(salida);
  encabezado(doc, 'HISTORIA CLÍNICA', `Documento confidencial · Impreso por: ${impresoPor ?? 'SaludIPS'}`);

  tituloSeccion(doc, 'Identificación del paciente');
  datosPaciente(doc, paciente);

  tituloSeccion(doc, `Evoluciones registradas (${paciente.historias.length})`);
  if (!paciente.historias.length) doc.text('El paciente aún no tiene evoluciones registradas.');

  paciente.historias.forEach((h, i) => {
    asegurarEspacio(doc, 90);
    if (i > 0) doc.moveDown(0.8);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(AZUL)
      .text(`${fechaLarga(h.fecha)}${h.cita ? ` · Cita #${h.cita.id} (${h.cita.tipo === 'EXAMEN' ? 'Examen' : 'Consulta'} ${h.cita.hora})` : ''}`);
    doc.font('Helvetica').fontSize(9).fillColor(GRIS).text(`Atendido por ${h.medico.nombre} — ${h.medico.especialidad ?? 'Medicina'}`);
    doc.moveDown(0.4).fillColor('#1d2b36');
    campo(doc, 'Motivo de consulta', h.motivoConsulta);
    campo(doc, 'Enfermedad actual', h.enfermedadActual);
    campo(doc, 'Antecedentes', h.antecedentes);
    const signos = [
      h.presionArterial && `TA ${h.presionArterial} mmHg`,
      h.frecuenciaCardiaca && `FC ${h.frecuenciaCardiaca} lpm`,
      h.temperatura && `T° ${h.temperatura} °C`,
      h.pesoKg && `Peso ${h.pesoKg} kg`,
      h.tallaCm && `Talla ${h.tallaCm} cm`,
      h.pesoKg && h.tallaCm && `IMC ${(h.pesoKg / (h.tallaCm / 100) ** 2).toFixed(1)}`,
    ].filter(Boolean).join('   ·   ');
    campo(doc, 'Signos vitales', signos);
    campo(doc, 'Examen físico', h.examenFisico);
    campo(doc, 'Diagnóstico', `${h.codigoCie10 ? `${h.codigoCie10} — ` : ''}${h.diagnostico}`);
    campo(doc, 'Plan de manejo', h.planTratamiento);
    const x = doc.page.margins.left;
    doc.moveTo(x, doc.y + 2).lineTo(doc.page.width - doc.page.margins.right, doc.y + 2).lineWidth(0.5).strokeColor(LINEA).stroke();
  });

  if (paciente.ordenes?.length) {
    tituloSeccion(doc, `Órdenes médicas emitidas (${paciente.ordenes.length})`);
    paciente.ordenes.forEach((o) => {
      asegurarEspacio(doc, 20);
      doc.font('Helvetica-Bold').fontSize(9.5).text(`${o.numero} · ${nombreTipoOrden(o.tipo)}`, { continued: true })
        .font('Helvetica').fillColor(GRIS).text(`  —  ${diaTexto(o.fecha)} · ${o.medico.nombre}`).fillColor('#1d2b36');
    });
  }

  pies(doc, 'Historia clínica — documento confidencial (Ley 23 de 1981, Res. 1995 de 1999). Prohibida su divulgación sin autorización del paciente.');
  doc.end();
  return doc;
}

// ---------- Orden médica ----------
export function generarOrdenPdf(orden, salida) {
  const doc = nuevoDocumento(`${nombreTipoOrden(orden.tipo)} ${orden.numero}`, orden.medico.nombre);
  doc.pipe(salida);
  const vence = new Date(new Date(orden.fecha).getTime() + orden.vigenciaDias * 86400000);
  encabezado(doc, nombreTipoOrden(orden.tipo).toUpperCase(), `N.º ${orden.numero} · Expedida el ${fechaLarga(orden.fecha)} · Válida hasta el ${fechaLarga(vence)}`);

  tituloSeccion(doc, 'Datos del paciente');
  datosPaciente(doc, orden.paciente);

  if (orden.historia) {
    tituloSeccion(doc, 'Diagnóstico');
    doc.font('Helvetica').fontSize(10).text(`${orden.historia.codigoCie10 ? `${orden.historia.codigoCie10} — ` : ''}${orden.historia.diagnostico}`);
  }

  tituloSeccion(doc, orden.tipo === 'MEDICAMENTO' ? 'Medicamentos formulados' : 'Detalle de la orden');
  const x = doc.page.margins.left;
  const ancho = doc.page.width - x - doc.page.margins.right;
  const cols = [28, ancho * 0.42, ancho * 0.16, ancho - 28 - ancho * 0.42 - ancho * 0.16];
  let y = doc.y;
  doc.rect(x, y, ancho, 18).fill(AZUL);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
  ['#', 'Descripción', 'Cantidad', 'Indicaciones'].forEach((t, i) => doc.text(t, x + cols.slice(0, i).reduce((a, b) => a + b, 0) + 5, y + 5, { width: cols[i] - 10 }));
  y += 18;
  orden.items.forEach((item, idx) => {
    const textos = [String(idx + 1), item.descripcion, item.cantidad ?? '—', item.indicaciones ?? '—'];
    doc.font('Helvetica').fontSize(9);
    const alto = Math.max(...textos.map((t, i) => doc.heightOfString(t, { width: cols[i] - 10 }))) + 10;
    if (y + alto > doc.page.height - doc.page.margins.bottom) { doc.addPage(); y = doc.page.margins.top; }
    if (idx % 2 === 1) doc.rect(x, y, ancho, alto).fill('#f5f8fb');
    doc.fillColor('#1d2b36');
    textos.forEach((t, i) => doc.text(t, x + cols.slice(0, i).reduce((a, b) => a + b, 0) + 5, y + 5, { width: cols[i] - 10 }));
    y += alto;
  });
  doc.moveTo(x, y).lineTo(x + ancho, y).lineWidth(0.5).strokeColor(LINEA).stroke();
  doc.x = x;
  doc.y = y + 8;

  if (orden.observaciones) campo(doc, 'Observaciones', orden.observaciones);
  firma(doc, orden.medico);

  pies(doc, `${orden.numero} · Documento generado electrónicamente por SaludIPS. Verifique su vigencia antes de dispensar o realizar el servicio.`);
  doc.end();
  return doc;
}
