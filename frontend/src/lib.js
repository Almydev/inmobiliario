export const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

/** Fecha de hoy (AAAA-MM-DD) en la hora local, no en UTC: de noche en Colombia UTC ya es mañana. */
export function hoy() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export const mesActual = () => hoy().slice(0, 7)

/** "2026-12" -> "diciembre de 2026" */
export function nombreMes(periodo) {
  const [a, m] = periodo.split('-').map(Number)
  return new Date(a, m - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
}

/** "2026-12-01" -> "01 dic 2026" */
export const fechaCorta = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : ''

/** Dias que faltan para una fecha ISO (negativo si ya paso); null si no hay fecha. */
export function diasHasta(iso) {
  if (!iso) return null
  return Math.round((new Date(`${iso}T00:00:00`) - new Date(`${hoy()}T00:00:00`)) / 86400000)
}

/** Guarda un Blob en Descargas con el nombre indicado. */
export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const MEDIOS = {
  BANCO: { texto: 'Banco', clase: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  EFECTIVO: { texto: 'Efectivo', clase: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
}

export const CONCEPTOS_DESCUENTO = [
  { valor: 'SERVICIOS_PUBLICOS', texto: 'Servicios públicos' },
  { valor: 'ARREGLOS_INMUEBLE', texto: 'Arreglos del inmueble' },
  { valor: 'ADMINISTRACION', texto: 'Administración' },
  { valor: 'GASTOS_BANCARIOS', texto: 'Gastos bancarios' },
  { valor: 'OTROS', texto: 'Otros' },
]

export const claseInput =
  'rounded-xl border border-line bg-surface px-3.5 py-2.5 text-ink outline-none transition placeholder:text-ink-soft/50 focus:border-ink-soft focus:ring-4 focus:ring-ink-soft/15'

/** Por donde entra el pago del inquilino (recibo de caja). */
export const MEDIOS_INGRESO = [
  { valor: 'BANCO', texto: 'Banco' },
  { valor: 'EFECTIVO', texto: 'Efectivo (caja)' },
]

export const descuentoVacio = () => ({ concepto: 'SERVICIOS_PUBLICOS', descripcion: '', valor: '' })

/** Descuentos tal como viajan al servidor: valores numericos y sin filas vacias. */
export const descuentosParaEnviar = (lista) =>
  (lista ?? []).filter((d) => d.valor !== '' && d.valor != null).map((d) => ({ concepto: d.concepto, descripcion: d.descripcion, valor: Number(d.valor) }))
