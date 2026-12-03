// src/middlewares/role.middleware.js — Hito 3: autorización por rol (siempre después de verificarToken)
import { noAutenticado, prohibido } from '../utils/errors.js';

// Uso: router.delete('/:id', verificarToken, autorizarRoles('ADMIN'), controlador.eliminar)
export function autorizarRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) return next(noAutenticado('Debes iniciar sesión'));
    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return next(prohibido(`Tu rol (${req.usuario.rol}) no puede hacer esto. Roles permitidos: ${rolesPermitidos.join(', ')}`));
    }
    next();
  };
}
