# Dockerfile — Core de SaludIPS (Express + Prisma + Socket.IO + Redis), puerto INTERNO 4001.
# Desde afuera se entra por el Gateway (servicios/gateway, puerto 4000). La misma imagen sirve para Railway.
FROM node:24-slim

# Prisma necesita OpenSSL para su motor de consultas
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1) Dependencias primero: esta capa se reutiliza mientras package*.json no cambie.
#    Se instalan también las de desarrollo: el CLI de prisma aplica las migraciones al arrancar
#    y vitest/supertest permiten correr las pruebas dentro del contenedor (docker compose exec core npm test).
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

# 2) Código (incluye public/ con la interfaz y tests/) y cliente de Prisma
COPY . .
RUN npx prisma generate

ENV NODE_ENV=production
ENV PORT=4001
EXPOSE 4001

# Aplica las migraciones pendientes y arranca el Core (Express + Socket.IO en el mismo puerto)
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
