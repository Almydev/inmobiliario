-- Segundo celular para inquilinos y propietarios
ALTER TABLE inquilinos ADD COLUMN telefono2 VARCHAR(30);
ALTER TABLE propietarios ADD COLUMN telefono2 VARCHAR(30);

-- Cada movimiento es de banco o de caja (efectivo). Todo lo anterior era de banco.
ALTER TABLE movimientos_banco ADD COLUMN medio VARCHAR(10) NOT NULL DEFAULT 'BANCO';
DROP INDEX IF EXISTS idx_movimientos_fecha;
CREATE INDEX idx_movimientos_medio_fecha ON movimientos_banco(medio, fecha, id);

-- Recibos de caja: el ingreso que se recibe del inquilino al pagar una cuenta de cobro
CREATE SEQUENCE recibo_caja_consecutivo START 1;
CREATE TABLE recibos_caja (
    id               BIGSERIAL PRIMARY KEY,
    consecutivo      BIGINT NOT NULL UNIQUE,
    fecha            DATE   NOT NULL,
    cuenta_cobro_id  BIGINT NOT NULL UNIQUE REFERENCES cuentas_cobro(id),
    valor            NUMERIC(14,2) NOT NULL,
    medio            VARCHAR(10) NOT NULL,
    observaciones    VARCHAR(300),
    creado_por       BIGINT REFERENCES usuarios(id),
    creado_en        TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_recibos_caja_fecha ON recibos_caja(fecha);

-- Las cuentas ya pagadas reciben su recibo (por banco, con la fecha en que se marcaron pagadas)
INSERT INTO recibos_caja (consecutivo, fecha, cuenta_cobro_id, valor, medio)
SELECT nextval('recibo_caja_consecutivo'), x.fecha_pago, x.id, x.total, 'BANCO'
FROM (SELECT id, total, COALESCE(CAST(pagado_en AS DATE), fecha) AS fecha_pago
      FROM cuentas_cobro WHERE estado = 'PAGADO' ORDER BY pagado_en, id) x;

-- Comprobantes de egreso: forma y fecha de pago
ALTER TABLE comprobantes_egreso ADD COLUMN medio_pago VARCHAR(10);
ALTER TABLE comprobantes_egreso ADD COLUMN fecha_pago DATE;
UPDATE comprobantes_egreso e SET medio_pago = 'BANCO',
       fecha_pago = COALESCE((SELECT MIN(m.fecha) FROM movimientos_banco m WHERE m.comprobante_egreso_id = e.id), e.fecha)
WHERE e.estado = 'PAGADO';

-- Descuentos al propietario discriminados por concepto (varios por comprobante)
CREATE TABLE egreso_descuentos (
    id                     BIGSERIAL PRIMARY KEY,
    comprobante_egreso_id  BIGINT NOT NULL REFERENCES comprobantes_egreso(id) ON DELETE CASCADE,
    concepto               VARCHAR(30) NOT NULL,
    descripcion            VARCHAR(200),
    valor                  NUMERIC(14,2) NOT NULL
);
CREATE INDEX idx_egreso_descuentos_comprobante ON egreso_descuentos(comprobante_egreso_id);

-- El descuento que ya existia queda como "Otros"
INSERT INTO egreso_descuentos (comprobante_egreso_id, concepto, descripcion, valor)
SELECT id, 'OTROS', 'Descuento registrado antes del detalle por concepto', otros_descuentos
FROM comprobantes_egreso WHERE otros_descuentos > 0;
