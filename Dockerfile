# Dockerfile — Hito 3: imagen de la API de SaludIPS (Node 22 + Prisma)
FROM node:22-slim

# Prisma necesita OpenSSL para su motor de consultas
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1) Dependencias primero: esta capa se reutiliza mientras package*.json no cambie
COPY package.json package-lock.json ./
RUN npm ci

# 2) Código y cliente de Prisma
COPY . .
RUN npx prisma generate

ENV NODE_ENV=production
EXPOSE 3000

# Aplica las migraciones pendientes y arranca la API (Express + Socket.IO en el mismo puerto)
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
