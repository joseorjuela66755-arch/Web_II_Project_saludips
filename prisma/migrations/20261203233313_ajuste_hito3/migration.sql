-- CreateIndex
CREATE INDEX "citas_pacienteId_fecha_hora_idx" ON "citas"("pacienteId", "fecha", "hora");
