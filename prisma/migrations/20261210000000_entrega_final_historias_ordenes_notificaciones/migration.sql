-- Entrega final: historias clínicas, órdenes médicas, notificaciones, registro tipo EPS y recuperación de contraseña

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('CC', 'TI', 'RC', 'CE', 'PA', 'PEP', 'CD');

-- CreateEnum
CREATE TYPE "Sexo" AS ENUM ('FEMENINO', 'MASCULINO', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoOrden" AS ENUM ('MEDICAMENTO', 'LABORATORIO', 'IMAGENOLOGIA', 'REMISION', 'INCAPACIDAD');

-- CreateEnum
CREATE TYPE "CanalNotificacion" AS ENUM ('EMAIL', 'SMS', 'SISTEMA');

-- CreateEnum
CREATE TYPE "TipoNotificacion" AS ENUM ('RECORDATORIO_CITA', 'CITA_AGENDADA', 'CITA_CANCELADA', 'ORDEN_EMITIDA', 'BIENVENIDA');

-- CreateEnum
CREATE TYPE "EstadoNotificacion" AS ENUM ('ENVIADA', 'SIMULADA', 'FALLIDA');

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "documento" VARCHAR(20),
ADD COLUMN     "registroMedico" VARCHAR(30),
ADD COLUMN     "resetTokenExpira" TIMESTAMP(3),
ADD COLUMN     "resetTokenHash" VARCHAR(64),
ADD COLUMN     "telefono" VARCHAR(20),
ADD COLUMN     "tipoDocumento" "TipoDocumento";

-- AlterTable
ALTER TABLE "pacientes" ADD COLUMN     "ciudad" VARCHAR(80),
ADD COLUMN     "direccion" VARCHAR(160),
ADD COLUMN     "sexo" "Sexo",
ADD COLUMN     "telefono" VARCHAR(20),
ADD COLUMN     "tipoDocumento" "TipoDocumento" NOT NULL DEFAULT 'CC';

-- AlterTable
ALTER TABLE "citas" ADD COLUMN     "motivoCancelacion" VARCHAR(200);

-- CreateTable
CREATE TABLE "historias_clinicas" (
    "id" SERIAL NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivoConsulta" TEXT NOT NULL,
    "enfermedadActual" TEXT,
    "antecedentes" TEXT,
    "presionArterial" VARCHAR(10),
    "frecuenciaCardiaca" INTEGER,
    "temperatura" DOUBLE PRECISION,
    "pesoKg" DOUBLE PRECISION,
    "tallaCm" DOUBLE PRECISION,
    "examenFisico" TEXT,
    "diagnostico" TEXT NOT NULL,
    "codigoCie10" VARCHAR(10),
    "planTratamiento" TEXT,
    "pacienteId" INTEGER NOT NULL,
    "medicoId" INTEGER NOT NULL,
    "citaId" INTEGER,

    CONSTRAINT "historias_clinicas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ordenes_medicas" (
    "id" SERIAL NOT NULL,
    "numero" VARCHAR(30) NOT NULL,
    "tipo" "TipoOrden" NOT NULL,
    "items" JSONB NOT NULL,
    "observaciones" TEXT,
    "vigenciaDias" INTEGER NOT NULL DEFAULT 30,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pacienteId" INTEGER NOT NULL,
    "medicoId" INTEGER NOT NULL,
    "citaId" INTEGER,
    "historiaId" INTEGER,

    CONSTRAINT "ordenes_medicas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" SERIAL NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL,
    "canal" "CanalNotificacion" NOT NULL,
    "titulo" VARCHAR(150) NOT NULL,
    "mensaje" TEXT NOT NULL,
    "destino" VARCHAR(120),
    "estado" "EstadoNotificacion" NOT NULL DEFAULT 'SIMULADA',
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" INTEGER,
    "pacienteId" INTEGER,
    "citaId" INTEGER,

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_documento_key" ON "usuarios"("documento");

-- CreateIndex
CREATE UNIQUE INDEX "historias_clinicas_citaId_key" ON "historias_clinicas"("citaId");

-- CreateIndex
CREATE INDEX "historias_clinicas_pacienteId_fecha_idx" ON "historias_clinicas"("pacienteId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "ordenes_medicas_numero_key" ON "ordenes_medicas"("numero");

-- CreateIndex
CREATE INDEX "ordenes_medicas_pacienteId_fecha_idx" ON "ordenes_medicas"("pacienteId", "fecha");

-- CreateIndex
CREATE INDEX "notificaciones_pacienteId_creadaEn_idx" ON "notificaciones"("pacienteId", "creadaEn");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_citaId_tipo_canal_key" ON "notificaciones"("citaId", "tipo", "canal");

-- AddForeignKey
ALTER TABLE "historias_clinicas" ADD CONSTRAINT "historias_clinicas_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historias_clinicas" ADD CONSTRAINT "historias_clinicas_medicoId_fkey" FOREIGN KEY ("medicoId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historias_clinicas" ADD CONSTRAINT "historias_clinicas_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "citas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordenes_medicas" ADD CONSTRAINT "ordenes_medicas_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordenes_medicas" ADD CONSTRAINT "ordenes_medicas_medicoId_fkey" FOREIGN KEY ("medicoId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordenes_medicas" ADD CONSTRAINT "ordenes_medicas_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "citas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordenes_medicas" ADD CONSTRAINT "ordenes_medicas_historiaId_fkey" FOREIGN KEY ("historiaId") REFERENCES "historias_clinicas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "pacientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_citaId_fkey" FOREIGN KEY ("citaId") REFERENCES "citas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
