// src/server.js — Semana 4: punto de arranque · Hito 3: servidor HTTP compartido con Socket.IO
import 'dotenv/config';
import http from 'node:http';
import app from './app.js';
import { iniciarSockets } from './sockets/index.js';

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET en el archivo .env (copia .env.example y define una clave larga y aleatoria).');
  process.exit(1);
}

const PUERTO = process.env.PORT ?? 3000;

// Socket.IO necesita el servidor HTTP de Node (no solo la app de Express) para compartir el mismo puerto
const servidor = http.createServer(app);
iniciarSockets(servidor);

servidor.listen(PUERTO, () => {
  console.log(`SaludIPS API en http://localhost:${PUERTO} (HTTP + Socket.IO)`);
});
