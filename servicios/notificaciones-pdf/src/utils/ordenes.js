// src/utils/ordenes.js — nombres legibles de los tipos de orden médica (sin dependencias de base de datos)
const NOMBRE_TIPO = {
  MEDICAMENTO: 'Fórmula médica',
  LABORATORIO: 'Orden de laboratorio',
  IMAGENOLOGIA: 'Orden de imágenes diagnósticas',
  REMISION: 'Remisión a especialista',
  INCAPACIDAD: 'Incapacidad médica',
};
export const nombreTipoOrden = (tipo) => NOMBRE_TIPO[tipo] ?? tipo;
