// src/app.js — Semana 4: ensamblaje de la app Express por capas · Hito 3: rutas de autenticación
import express from 'express';
import morgan from 'morgan';
import authRouter from './routes/auth.routes.js';
import pacientesRouter from './routes/pacientes.routes.js';
import citasRouter from './routes/citas.routes.js';
import { logger } from './middlewares/logger.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

app.use(morgan('dev'));
app.use(logger);
app.use(express.json());
// Express 5 deja req.body en undefined cuando la petición no trae cuerpo; así Zod informa campo por campo, como en Express 4
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get('/', (req, res) => res.json({ nombre: 'SaludIPS API', version: '1.0' }));
app.use('/api/auth', authRouter);
app.use('/api/pacientes', pacientesRouter);
app.use('/api/citas', citasRouter);

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(errorHandler); // Semana 4: siempre al final de la cadena

export default app;
