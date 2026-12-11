// src/utils/validators/texto.js — Semana 14 (XSS): defensa en la entrada para todo campo de texto libre
// El curso usa .escape() de express-validator; como este proyecto valida con Zod, la defensa equivalente es
// rechazar las etiquetas HTML con 400. Ventaja: "Clínica San José & Cía" se guarda tal cual, sin "&amp;".
// La salida también se protege: el correo escapa HTML y el frontend pinta con textContent.
import { z } from 'zod';

const ETIQUETA_HTML = /[<>]/;

export const textoLibre = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((t) => !ETIQUETA_HTML.test(t), 'No se permiten etiquetas HTML (< >) en este campo');
