# Dockerfile — microservicio notificaciones-pdf (PDFKit + Nodemailer), puerto 4002
FROM node:24-slim

WORKDIR /app

# Solo dependencias de producción (vitest y supertest se usan en CI, no en la imagen)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

ENV NODE_ENV=production
ENV PORT=4002
EXPOSE 4002

# Se ejecuta con el usuario sin privilegios que trae la imagen oficial de Node
USER node

HEALTHCHECK --interval=10s --timeout=5s --retries=5 --start-period=10s \
  CMD node -e "fetch('http://localhost:4002/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
