// src/middlewares/validateQuery.js — Semana 7: igual que validate.js, pero para req.query
// El resultado ya convertido por Zod queda en req.filtros (req.query no se reescribe).
import '../utils/validators/zodEs.js'; // mensajes genéricos de Zod en español

export function validateQuery(esquema) {
  return (req, res, next) => {
    const resultado = esquema.safeParse(req.query);
    if (!resultado.success) {
      return res.status(400).json({
        error: 'Datos inválidos',
        detalles: resultado.error.issues.map((i) => ({
          campo: i.path.join('.'),
          mensaje: i.message,
        })),
      });
    }
    req.filtros = resultado.data;
    next();
  };
}
