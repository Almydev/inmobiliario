import { useState } from 'react'
import { api } from '../api'
import { useBloqueo } from '../hooks'
import { descuentosParaEnviar, moneda } from '../lib'
import Boton from './Boton'
import EditorDescuentos from './EditorDescuentos'
import ModalBase from './ModalBase'

/** Cambiar los descuentos de un comprobante de egreso aun no pagado. */
export default function ModalDescuentos({ fila, onCerrar, onListo }) {
  const [lista, setLista] = useState(() => fila.descuentos.map((d) => ({ concepto: d.concepto, descripcion: d.descripcion ?? '', valor: d.valor })))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()
  const neto = Number(fila.valorBruto) - Number(fila.valorAdministracion) - lista.reduce((s, d) => s + (Number(d.valor) || 0), 0)

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      setGuardando(true)
      try {
        await api(`/api/comprobantes-egreso/${fila.id}/descuentos`, { method: 'PUT', body: { descuentos: descuentosParaEnviar(lista) } })
        onListo(`Descuentos del comprobante No. ${fila.consecutivo} actualizados.`)
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  return (
    <ModalBase titulo={`Descuentos · No. ${fila.consecutivo}`} onCerrar={onCerrar} onSubmit={enviar}>
      <p className="mt-1 text-sm text-ink-soft/80">{fila.propietario} · {fila.inmueble}</p>
      <div className="mt-5">
        <EditorDescuentos valor={lista} onCambio={setLista} />
      </div>
      <p className="mt-4 rounded-xl bg-subtle px-4 py-3 text-sm">
        Arriendo {moneda.format(fila.valorBruto)} − administración {moneda.format(fila.valorAdministracion)} − descuentos ={' '}
        <span className={`font-semibold tabular-nums ${neto < 0 ? 'text-red-700' : 'text-ink'}`}>{moneda.format(neto)}</span>
      </p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Boton type="button" variante="suave" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar descuentos'}</Boton>
      </div>
    </ModalBase>
  )
}
