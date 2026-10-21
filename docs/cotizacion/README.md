# Cotización Almydev → Inmobiliarias 360

- `cotizacion.json`: datos (cliente, módulos, valores, condiciones). Para otra cotización se edita solo este archivo.
- `tipografia.css`: **única fuente de verdad tipográfica** (familia, escala, pesos, interlineado y roles). Fuente Segoe UI (la de la cotización de La Rivera Spa), tomada del sistema; no se redistribuye. Respaldo: Inter (OFL) en `fuentes/`.
- `plantilla.css`: layout y color; usa solo los roles de `tipografia.css`.
- `generar.cjs`: `node generar.cjs [datos.json]` → PDF en `salida/` (requiere Chrome o Edge).

Los valores ($ 800.000 por módulo, $ 400.000 mensual) siguen el modelo de la cotización de La Rivera Spa; ajustarlos en el JSON.
