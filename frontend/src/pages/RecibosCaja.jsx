import { useCallback, useEffect, useState } from 'react'
import { api, apiArchivo } from '../api'
import Boton from '../components/Boton'
import ModalPago from '../components/ModalPago'
import { MEDIOS, MEDIOS_INGRESO, claseInput, descargar, fechaCorta, mesActual, moneda, nombreMes } from '../lib'

function Resumen({ titulo, valor, detalle }) {
  return (
    <div className="rounded-2xl border border-line/60 bg-surface p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-soft/70">{titulo}</p>
      <p className="mt-1 font-display text-2xl tabular-nums text-ink">{moneda.format(valor)}</p>
      {detalle && <p className="text-xs text-ink-soft/70">{detalle}</p>}
    </div>
  )
}

/** Nuevo recibo: se elige una cuenta de cobro pendiente y se registra su pago. */
function ModalNuevoRecibo({ onCerrar, onCreado }) {
  const [cuentas, setCuentas] = useState([])
  const [cuentaId, setCuentaId] = useState('')

  useEffect(() => {
    api('/api/cuentas-cobro?q=&periodo=')
      .then((filas) => setCuentas(filas.filter((c) => c.estado !== 'PAGADO')))
      .catch(() => setCuentas([]))
  }, [])

  const cuenta = cuentas.find((c) => String(c.id) === cuentaId)

  async function confirmar(body) {
    if (!cuenta) throw new Error('Elige la cuenta de cobro que se pagó.')
    const r = await api('/api/recibos-caja', { method: 'POST', body: { cuentaCobroId: cuenta.id, ...body } })
    onCreado(r)
  }

  return (
    <ModalPago
      titulo="Nuevo recibo de caja"
      resumen="Registra el pago de una cuenta de cobro pendiente."
      medios={MEDIOS_INGRESO}
      conObservaciones
      textoBoton="Crear recibo"
      onConfirmar={confirmar}
      onCerrar={onCerrar}
      antes={
        <div>
          <label htmlFor="cuenta" className="mb-1 block text-sm font-medium text-ink">Cuenta de cobro</label>
          <select id="cuenta" required value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} className={`${claseInput} w-full`}>
            <option value="">Seleccionar…</option>
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                No. {c.consecutivo} · {c.inquilino} · {nombreMes(c.periodo)} · {moneda.format(c.total)}
              </option>
            ))}
          </select>
          {cuentas.length === 0 && <p className="mt-1 text-xs text-ink-soft/70">No hay cuentas de cobro pendientes de pago.</p>}
        </div>
      }
    />
  )
}

export default function RecibosCaja() {
  const [filas, setFilas] = useState([])
  const [q, setQ] = useState('')
  const [periodo, setPeriodo] = useState(mesActual())
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)
  const [modal, setModal] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setFilas(await api(`/api/recibos-caja?q=${encodeURIComponent(q)}&periodo=${periodo}`))
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.message })
    } finally {
      setCargando(false)
    }
  }, [q, periodo])

  useEffect(() => {
    const t = setTimeout(cargar, 250)
    return () => clearTimeout(t)
  }, [cargar])

  const cerrar = useCallback(() => setModal(false), [])

  async function descargarPdf(r) {
    try {
      const { blob, nombre } = await apiArchivo(`/api/recibos-caja/${r.id}/pdf`)
      descargar(blob, nombre ?? `Recibo de caja ${r.consecutivo}.pdf`)
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.message })
    }
  }

  const suma = (medio) => filas.filter((r) => !medio || r.medio === medio).reduce((s, r) => s + Number(r.valor), 0)
  const cuenta = (medio) => filas.filter((r) => r.medio === medio).length

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">Recibos de caja</h1>
          <p className="mt-1 text-sm text-ink-soft/80">Ingresos recibidos de los inquilinos, por banco o en efectivo, con la fecha real del pago.</p>
        </div>
        <Boton onClick={() => setModal(true)}>+ Nuevo recibo</Boton>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input type="month" value={periodo} onChange={(e) => e.target.value && setPeriodo(e.target.value)} aria-label="Mes del pago" className={claseInput} />
        <input type="search" placeholder="Buscar por inquilino o inmueble…" value={q} onChange={(e) => setQ(e.target.value)} className={`${claseInput} min-w-64 flex-1`} />
      </div>

      {aviso && (
        <p
          role={aviso.tipo === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-xl border px-4 py-3 text-sm ${aviso.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300' : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'}`}
        >
          {aviso.texto}
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Resumen titulo="Recibido por banco" valor={suma('BANCO')} detalle={`${cuenta('BANCO')} recibo(s)`} />
        <Resumen titulo="Recibido en efectivo" valor={suma('EFECTIVO')} detalle={`${cuenta('EFECTIVO')} recibo(s)`} />
        <Resumen titulo="Total recibido" valor={suma()} detalle={nombreMes(periodo)} />
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-line/60 bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-subtle text-xs uppercase tracking-wider text-ink-soft">
            <tr>
              <th className="px-4 py-3 font-semibold">N°</th>
              <th className="px-4 py-3 font-semibold">Fecha del pago</th>
              <th className="px-4 py-3 font-semibold">Inquilino</th>
              <th className="px-4 py-3 font-semibold">Cuenta de cobro</th>
              <th className="px-4 py-3 font-semibold">Forma</th>
              <th className="px-4 py-3 text-right font-semibold">Valor</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={7} className="px-4 py-10 text-center text-ink-soft/70">Cargando…</td></tr>}
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-ink-soft/70">No hay recibos de caja con pagos de este mes.</td></tr>
            )}
            {filas.map((r) => (
              <tr key={r.id} className="border-t border-line/40 transition hover:bg-page">
                <td className="px-4 py-3 font-medium">{r.consecutivo}</td>
                <td className="whitespace-nowrap px-4 py-3">{fechaCorta(r.fecha)}</td>
                <td className="px-4 py-3">
                  {r.inquilino}
                  <span className="block text-xs text-ink-soft/70">{r.inmueble}</span>
                </td>
                <td className="px-4 py-3">
                  No. {r.cuentaConsecutivo}
                  <span className="block text-xs text-ink-soft/70">{nombreMes(r.periodo)}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${MEDIOS[r.medio].clase}`}>{MEDIOS[r.medio].texto}</span>
                  {r.observaciones && <span className="mt-1 block text-xs text-ink-soft/70">{r.observaciones}</span>}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{moneda.format(r.valor)}</td>
                <td className="px-4 py-3 text-right text-sm font-medium">
                  <button onClick={() => descargarPdf(r)} className="text-ink-soft transition hover:text-ink">Descargar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <ModalNuevoRecibo
          onCerrar={cerrar}
          onCreado={(r) => {
            setModal(false)
            setAviso({ tipo: 'ok', texto: `Recibo de caja No. ${r.consecutivo} creado (${MEDIOS[r.medio].texto.toLowerCase()}, ${fechaCorta(r.fecha)}).` })
            if (r.fecha.slice(0, 7) !== periodo) setPeriodo(r.fecha.slice(0, 7))
            else cargar()
          }}
        />
      )}
    </div>
  )
}
