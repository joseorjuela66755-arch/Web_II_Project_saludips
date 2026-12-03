-- AlterEnum
ALTER TYPE "Rol" ADD VALUE 'PACIENTE';

-- AlterTable
ALTER TABLE "pacientes" ADD COLUMN     "email" VARCHAR(120),
ADD COLUMN     "usuarioId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "pacientes_usuarioId_key" ON "pacientes"("usuarioId");

-- AddForeignKey
ALTER TABLE "pacientes" ADD CONSTRAINT "pacientes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
