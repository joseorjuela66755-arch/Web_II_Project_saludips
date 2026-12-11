// src/utils/validators/zodEs.js — mensajes de Zod en español para los casos genéricos
// (los mensajes específicos de cada campo se definen en los esquemas y tienen prioridad)
import { z } from 'zod';

z.setErrorMap((issue, ctx) => {
  if (issue.code === z.ZodIssueCode.invalid_type) {
    if (issue.received === 'undefined' || issue.received === 'null') return { message: 'Este campo es obligatorio' };
    return { message: `Tipo de dato no válido (se esperaba ${issue.expected})` };
  }
  if (issue.code === z.ZodIssueCode.too_small && issue.type === 'string') return { message: `Debe tener al menos ${issue.minimum} caracteres` };
  if (issue.code === z.ZodIssueCode.too_big && issue.type === 'string') return { message: `No puede superar ${issue.maximum} caracteres` };
  if (issue.code === z.ZodIssueCode.too_small && issue.type === 'number') return { message: `Debe ser mayor o igual a ${issue.minimum}` };
  if (issue.code === z.ZodIssueCode.too_big && issue.type === 'number') return { message: `Debe ser menor o igual a ${issue.maximum}` };
  if (issue.code === z.ZodIssueCode.invalid_enum_value) return { message: `Valor no válido. Opciones: ${issue.options.join(', ')}` };
  if (issue.code === z.ZodIssueCode.unrecognized_keys) return { message: `Campos no permitidos: ${issue.keys.join(', ')}` };
  return { message: ctx.defaultError };
});
