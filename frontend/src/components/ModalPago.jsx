import { useState } from 'react'
import { useBloqueo } from '../hooks'
import { claseInput, hoy } from '../lib'
import Boton from './Boton'
import ModalBase from './ModalBase'

/**
 * Registrar un pago: fecha real del pago (puede ser anterior a hoy, no futura) y medio (banco o efectivo).
 * `medios`: [{ valor: 'BANCO' | 'EFECTIVO', texto }]. `onConfirmar(body)` hace la llamada; si falla muestra el error.
 */
export default function ModalPago({ titulo, resumen, medios, conObservaciones = false, textoBoton = 'Registrar pago', antes, onConfirmar, onCerrar }) {
  const [fecha, setFecha] = useState(hoy())
  const [medio, setMedio] = useState(medios[0].valor)
  const [observaciones, setObservaciones] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      if (fecha > hoy()) {
        setError('La fecha del pago no puede ser futura.')
        return
      }
      setGuardando(true)
      try {
        await onConfirmar({ fecha, medio, ...(conObservaciones ? { observaciones } : {}) })
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  return (
    <ModalBase titulo={titulo} onCerrar={onCerrar} onSubmit={enviar}>
      {resumen && <p className="mt-1 text-sm text-ink-soft/80">{resumen}</p>}
      <div className="mt-5 space-y-4">
        {antes}
        <div>
          <label htmlFor="fecha-pago" className="mb-1 block text-sm font-medium text-ink">Fecha en que se hizo el pago</label>
          <input id="fecha-pago" type="date" required max={hoy()} value={fecha} onChange={(e) => setFecha(e.target.value)} className={`${claseInput} w-full`} />
          <p className="mt-1 text-xs text-ink-soft/70">Si el pago fue otro día, pon esa fecha: así queda en el mes correcto del cuadre.</p>
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium text-ink">Forma de pago</span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Forma de pago">
            {medios.map((m) => (
              <button
                type="button"
                key={m.valor}
                role="radio"
                aria-checked={medio === m.valor}
                onClick={() => setMedio(m.valor)}
                className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition ${medio === m.valor ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink hover:bg-subtle'}`}
              >
                {m.texto}
              </button>
            ))}
          </div>
        </div>
        {conObservaciones && (
          <div>
            <label htmlFor="observaciones" className="mb-1 block text-sm font-medium text-ink">Observaciones (opcional)</label>
            <input id="observaciones" maxLength={300} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className={`${claseInput} w-full`} />
          </div>
        )}
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Boton type="button" variante="suave" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : textoBoton}</Boton>
      </div>
    </ModalBase>
  )
}
