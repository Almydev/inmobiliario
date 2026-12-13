-- Historial de quien ocupa cada inmueble: fecha de ingreso, fin del contrato y fecha de salida.
CREATE TABLE ocupaciones (
    id            BIGSERIAL PRIMARY KEY,
    inmueble_id   BIGINT       NOT NULL REFERENCES inmuebles(id),
    inquilino_id  BIGINT       NOT NULL REFERENCES inquilinos(id),
    fecha_ingreso DATE         NOT NULL,
    fin_contrato  DATE,
    fecha_salida  DATE,
    observacion   VARCHAR(300),
    creado_por    BIGINT,
    creado_en     TIMESTAMP    NOT NULL DEFAULT now(),
    CONSTRAINT ck_ocupacion_fechas CHECK (fecha_salida IS NULL OR fecha_salida >= fecha_ingreso),
    CONSTRAINT ck_ocupacion_contrato CHECK (fin_contrato IS NULL OR fin_contrato >= fecha_ingreso)
);

-- Un inmueble tiene a lo sumo una ocupacion abierta (sin fecha de salida)
CREATE UNIQUE INDEX uq_ocupacion_abierta ON ocupaciones(inmueble_id) WHERE fecha_salida IS NULL;
CREATE INDEX idx_ocupaciones_inmueble ON ocupaciones(inmueble_id, fecha_ingreso);
CREATE INDEX idx_ocupaciones_inquilino ON ocupaciones(inquilino_id) WHERE fecha_salida IS NULL;

-- Los inquilinos asignados hoy quedan con una ocupacion abierta. Ingreso: su primera cuenta de cobro en el
-- inmueble o, si no tiene, la fecha en que se creo el inmueble.
INSERT INTO ocupaciones (inmueble_id, inquilino_id, fecha_ingreso)
SELECT i.id, i.inquilino_id,
       COALESCE((SELECT MIN(c.fecha) FROM cuentas_cobro c
                  WHERE c.inmueble_id = i.id AND c.inquilino_id = i.inquilino_id),
                CAST(i.creado_en AS DATE))
FROM inmuebles i
WHERE i.inquilino_id IS NOT NULL;

-- Cobro proporcional: dias cobrados en la cuenta (30 = mes completo)
ALTER TABLE cuentas_cobro ADD COLUMN dias INTEGER NOT NULL DEFAULT 30;
ALTER TABLE cuentas_cobro ADD CONSTRAINT ck_cuenta_cobro_dias CHECK (dias BETWEEN 1 AND 30);

-- En un mismo mes un inmueble puede tener la cuenta del inquilino que sale y la del que entra
DROP INDEX uq_cuenta_cobro_inmueble_periodo;
CREATE UNIQUE INDEX uq_cuenta_cobro_inmueble_periodo_inquilino ON cuentas_cobro(inmueble_id, periodo, inquilino_id);
