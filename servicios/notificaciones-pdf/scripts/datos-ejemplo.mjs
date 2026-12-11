// scripts/datos-ejemplo.mjs — datos ficticios de una paciente atendida (los usan el generador de ejemplos y las pruebas)
// Paciente registrado desde el formulario "Regístrate" (datos ficticios)
export const paciente = {
  id: 3, nombre: 'Valentina Arango Marín', tipoDocumento: 'CC', documento: '1017224455', fechaNacimiento: '1996-08-14T00:00:00.000Z',
  sexo: 'FEMENINO', epsNombre: 'Sanitas', telefono: '3015557788', direccion: 'Calle 48 # 22-15', ciudad: 'Manizales', email: 'valentina@correo.com',
};
export const medico = { id: 1, nombre: 'Dra. Ana María Restrepo', especialidad: 'Medicina General', registroMedico: 'RM-17-4521' };
export const cardiologo = { id: 5, nombre: 'Dr. Julián Ospina', especialidad: 'Cardiología', registroMedico: 'RM-17-9001' };

export const historias = [
  {
    id: 2, fecha: '2026-12-09T14:30:00.000Z', medico,
    cita: { id: 8, fecha: '2026-12-09T00:00:00.000Z', hora: '09:30', tipo: 'CONSULTA' },
    motivoConsulta: 'Control de presión arterial y cefalea ocasional.',
    enfermedadActual: 'Paciente con cifras tensionales elevadas en tomas domiciliarias (140/90) durante las últimas dos semanas. Cefalea occipital leve al final del día. Niega dolor torácico, disnea o alteraciones visuales.',
    antecedentes: 'Madre hipertensa. Alergia a la penicilina. No fuma. Actividad física dos veces por semana.',
    presionArterial: '138/88', frecuenciaCardiaca: 78, temperatura: 36.6, pesoKg: 64, tallaCm: 163,
    examenFisico: 'Buen estado general. Ruidos cardiacos rítmicos sin soplos. Pulmones bien ventilados. Sin edemas.',
    diagnostico: 'Hipertensión arterial esencial (primaria), en estudio', codigoCie10: 'I10',
    planTratamiento: 'Dieta hiposódica, actividad física 150 min/semana, monitoreo domiciliario de presión arterial. Se solicitan paraclínicos y control en 1 mes con resultados.',
  },
  {
    id: 1, fecha: '2026-10-15T15:00:00.000Z', medico: cardiologo,
    cita: { id: 3, fecha: '2026-10-15T00:00:00.000Z', hora: '10:00', tipo: 'CONSULTA' },
    motivoConsulta: 'Palpitaciones esporádicas.',
    presionArterial: '122/80', frecuenciaCardiaca: 96, temperatura: 36.8, pesoKg: 63, tallaCm: 163,
    examenFisico: 'Ritmo regular, sin soplos. Tiroides no palpable.',
    diagnostico: 'Palpitaciones', codigoCie10: 'R00.2',
    planTratamiento: 'Electrocardiograma en reposo y Holter de 24 horas. Disminuir consumo de cafeína.',
  },
];

export const ordenLaboratorio = {
  id: 7, numero: 'OM-2026-000007', tipo: 'LABORATORIO', fecha: '2026-12-09T14:45:00.000Z', vigenciaDias: 30,
  paciente, medico, historia: { id: 2, diagnostico: historias[0].diagnostico, codigoCie10: 'I10' },
  items: [
    { descripcion: 'Hemograma completo', cantidad: '1', indicaciones: 'No requiere ayuno' },
    { descripcion: 'Perfil lipídico (colesterol total, HDL, LDL, triglicéridos)', cantidad: '1', indicaciones: 'Ayuno de 12 horas' },
    { descripcion: 'Glicemia basal', cantidad: '1', indicaciones: 'Ayuno de 8 horas' },
    { descripcion: 'Creatinina sérica y uroanálisis', cantidad: '1', indicaciones: 'Primera orina de la mañana' },
  ],
  observaciones: 'Traer los resultados al control en un mes. Presentar documento de identidad en el laboratorio.',
};
export const formula = {
  id: 8, numero: 'OM-2026-000008', tipo: 'MEDICAMENTO', fecha: '2026-12-09T14:50:00.000Z', vigenciaDias: 30,
  paciente, medico, historia: { id: 2, diagnostico: historias[0].diagnostico, codigoCie10: 'I10' },
  items: [
    { descripcion: 'Losartán 50 mg tableta', cantidad: '30 tabletas', indicaciones: '1 tableta diaria en la mañana, por 30 días' },
    { descripcion: 'Acetaminofén 500 mg tableta', cantidad: '10 tabletas', indicaciones: '1 tableta cada 8 horas si hay cefalea (máximo 3 al día)' },
  ],
  observaciones: 'Paciente alérgica a la penicilina.',
};
