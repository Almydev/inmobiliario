import { CONCEPTOS_DESCUENTO, claseInput, descuentoVacio, moneda } from '../lib'

/** Lista editable de descuentos al propietario, cada uno con su concepto. Se pueden agregar varios. */
export default function EditorDescuentos({ valor, onCambio }) {
  const lista = valor ?? []
  const cambiar = (i, campo, v) => onCambio(lista.map((d, k) => (k === i ? { ...d, [campo]: v } : d)))
  const total = lista.reduce((s, d) => s + (Number(d.valor) || 0), 0)

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink">Descuentos al propietario</span>
        <button type="button" onClick={() => onCambio([...lista, descuentoVacio()])} className="text-sm font-medium text-ink-soft transition hover:text-ink">
          + Agregar descuento
        </button>
      </div>
      {lista.length === 0 && <p className="mt-1 text-xs text-ink-soft/70">Sin descuentos. Agrega uno por cada concepto (servicios, arreglos, administración…).</p>}
      <div className="mt-2 space-y-3">
        {lista.map((d, i) => (
          <div key={i} className="rounded-xl border border-line/70 p-3">
            <div className="grid grid-cols-[1fr_8rem] gap-2">
              <select aria-label={`Concepto del descuento ${i + 1}`} value={d.concepto} onChange={(e) => cambiar(i, 'concepto', e.target.value)} className={`${claseInput} w-full`}>
                {CONCEPTOS_DESCUENTO.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
              </select>
              <input
                aria-label={`Valor del descuento ${i + 1}`}
                type="number"
                min="1"
                step="any"
                required
                placeholder="Valor"
                value={d.valor}
                onChange={(e) => cambiar(i, 'valor', e.target.value)}
                className={`${claseInput} w-full`}
              />
            </div>
            <div className="mt-2 flex gap-2">
              <input
                aria-label={`Descripción del descuento ${i + 1}`}
                maxLength={200}
                required={d.concepto === 'OTROS'}
                placeholder={d.concepto === 'OTROS' ? 'Describe el descuento (obligatorio)' : 'Descripción (opcional)'}
                value={d.descripcion}
                onChange={(e) => cambiar(i, 'descripcion', e.target.value)}
                className={`${claseInput} w-full`}
              />
              <button type="button" onClick={() => onCambio(lista.filter((_, k) => k !== i))} aria-label={`Quitar descuento ${i + 1}`} className="rounded-xl px-3 text-sm text-red-700/80 transition hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-500/10">
                Quitar
              </button>
            </div>
          </div>
        ))}
      </div>
      {lista.length > 0 && <p className="mt-2 text-right text-sm text-ink-soft">Total descuentos: <span className="font-semibold tabular-nums text-ink">{moneda.format(total)}</span></p>}
    </div>
  )
}
