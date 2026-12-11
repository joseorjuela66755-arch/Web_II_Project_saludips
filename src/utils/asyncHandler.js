// src/utils/asyncHandler.js — Semana 16: envuelve un controlador async y reenvía cualquier error a next()
// Así los controladores no repiten try/catch: el error termina en manejadorErrores (src/middlewares/errores.js).
// (En Express 5 los rechazos ya llegan a next(); el wrapper deja explícito el contrato y funciona igual en Express 4.)
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export default asyncHandler;
