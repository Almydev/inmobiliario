import { useEffect, useState } from 'react'
import { api } from '../api'
import { useBloqueo } from '../hooks'
import { claseInput, fechaCorta, hoy, moneda, nombreMes } from '../lib'
import Boton from './Boton'
import ModalBase from './ModalBase'

/** Ventanas para asignar inquilino, registrar su salida, ajustar el contrato y ver el historial de un inmueble. */

const caja = 'rounded-xl border px-4 py-3 text-sm'
const aviso = `${caja} border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200`
const errorCaja = `${caja} border-red-200 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300`

function MensajeError({ texto }) {
  return texto ? <p role="alert" className={`mt-4 ${errorCaja}`}>{texto}</p> : null
}

function Campo({ id, etiqueta, ayuda, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink">{etiqueta}</label>
      {children}
      {ayuda && <p className="mt-1 text-xs text-ink-soft/70">{ayuda}</p>}
    </div>
  )
}

/** Suma meses a una fecha ISO (yyyy-mm-dd) y resta un dia: contrato de 12 meses desde el 1 de marzo vence el 28 de febrero. */
function finDeContrato(inicio, meses) {
  const d = new Date(`${inicio}T00:00:00`)
  d.setMonth(d.getMonth() + meses)
  d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function FinContrato({ inicio, valor, onCambio }) {
  return (
    <Campo id="fin-contrato" etiqueta="Fin del contrato (opcional)" ayuda="Con esta fecha el panel avisa 30 días antes de que venza.">
      <input id="fin-contrato" type="date" min={inicio} value={valor} onChange={(e) => onCambio(e.target.value)} className={`${claseInput} w-full`} />
      <div className="mt-2 flex flex-wrap gap-2">
        {[6, 12].map((m) => (
          <button
            key={m}
            type="button"
            disabled={!inicio}
            onClick={() => onCambio(finDeContrato(inicio, m))}
            className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink-soft transition hover:bg-subtle hover:text-ink disabled:opacity-50"
          >
            {m} meses
          </button>
        ))}
        {valor && (
          <button type="button" onClick={() => onCambio('')} className="rounded-lg px-2.5 py-1 text-xs font-medium text-ink-soft hover:text-ink">
            Sin fecha
          </button>
        )}
      </div>
    </Campo>
  )
}

export function ModalAsignar({ inmueble, onCerrar, onListo }) {
  const [inquilinos, setInquilinos] = useState([])
  const [inquilinoId, setInquilinoId] = useState('')
  const [otros, setOtros] = useState([])
  const [confirmado, setConfirmado] = useState(false)
  const [fechaIngreso, setFechaIngreso] = useState(hoy())
  const [finContrato, setFinContrato] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()

  useEffect(() => {
    api('/api/inquilinos?q=').then((f) => setInquilinos(f.filter((i) => i.activo))).catch((e) => setError(e.message))
  }, [])

  function elegir(id) {
    setInquilinoId(id)
    setOtros([])
    setConfirmado(false)
    if (id) api(`/api/inquilinos/${id}/ocupaciones`).then(setOtros).catch((e) => setError(e.message))
  }

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      setGuardando(true)
      try {
        await api(`/api/inmuebles/${inmueble.id}/ocupacion`, {
          method: 'POST',
          body: { inquilinoId: Number(inquilinoId), fechaIngreso, finContrato: finContrato || null, confirmar: confirmado },
        })
        const nombre = inquilinos.find((i) => String(i.id) === String(inquilinoId))?.nombre
        onListo(`${nombre} quedó asignado a ${inmueble.descripcion} desde el ${fechaCorta(fechaIngreso)}.`)
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  const requiereConfirmar = otros.length > 0
  return (
    <ModalBase titulo="Asignar inquilino" onCerrar={onCerrar} onSubmit={enviar}>
      <p className="mt-1 text-sm text-ink-soft/80">{inmueble.descripcion} · {inmueble.direccion} · {moneda.format(inmueble.canon)}</p>
      <div className="mt-5 space-y-4">
        <Campo id="inquilino" etiqueta="Inquilino">
          <select id="inquilino" required value={inquilinoId} onChange={(e) => elegir(e.target.value)} className={`${claseInput} w-full`}>
            <option value="">Seleccionar…</option>
            {inquilinos.map((i) => (
              <option key={i.id} value={i.id}>{i.nombre} · {i.documento}</option>
            ))}
          </select>
        </Campo>
        {requiereConfirmar && (
          <div className={aviso} role="alert">
            <p className="font-semibold">Este inquilino ya tiene {otros.length === 1 ? 'un inmueble asignado' : `${otros.length} inmuebles asignados`}:</p>
            <ul className="mt-1 list-disc pl-5">
              {otros.map((o) => (
                <li key={o.id}>{o.inmueble} <span className="opacity-75">(desde el {fechaCorta(o.fechaIngreso)})</span></li>
              ))}
            </ul>
            <label className="mt-3 flex items-start gap-2 font-medium">
              <input type="checkbox" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
              Verifiqué la información y sí debe quedar también en este inmueble.
            </label>
          </div>
        )}
        <Campo id="fecha-ingreso" etiqueta="Fecha de ingreso">
          <input id="fecha-ingreso" type="date" required value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} className={`${claseInput} w-full`} />
        </Campo>
        <FinContrato inicio={fechaIngreso} valor={finContrato} onCambio={setFinContrato} />
      </div>
      <MensajeError texto={error} />
      <div className="mt-6 flex justify-end gap-3">
        <Boton type="button" variante="suave" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={guardando || (requiereConfirmar && !confirmado)}>{guardando ? 'Guardando…' : 'Asignar'}</Boton>
      </div>
    </ModalBase>
  )
}

export function ModalSalida({ inmueble, onCerrar, onListo }) {
  const [resumen, setResumen] = useState(null)
  const [fecha, setFecha] = useState(hoy())
  const [observacion, setObservacion] = useState('')
  const [cuentaFinal, setCuentaFinal] = useState(false)
  const [dias, setDias] = useState(Math.min(30, Number(hoy().slice(8, 10))))
  const [admin, setAdmin] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()

  useEffect(() => {
    api(`/api/inmuebles/${inmueble.id}/salida`).then(setResumen).catch((e) => setError(e.message))
  }, [inmueble.id])

  const periodoSalida = fecha.slice(0, 7)
  const yaTieneCuenta = resumen?.periodosConCuenta.includes(periodoSalida)
  const diasNum = Number(dias)
  const valorCuenta = Math.round((inmueble.canon * diasNum) / 30)

  function cambiarFecha(v) {
    setFecha(v)
    if (v) setDias(Math.min(30, Number(v.slice(8, 10))))
  }

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      setGuardando(true)
      try {
        const generar = cuentaFinal && !yaTieneCuenta
        const r = await api(`/api/inmuebles/${inmueble.id}/salida`, {
          method: 'POST',
          body: { fecha, observacion, diasCuentaFinal: generar ? diasNum : null, aplicarAdministracion: generar && admin },
        })
        onListo(
          `Salida de ${resumen.inquilino} registrada: ${inmueble.descripcion} quedó disponible.` +
            (r.cuentaFinalId ? ` Se generó la cuenta de cobro No. ${r.cuentaFinalConsecutivo} por ${moneda.format(r.cuentaFinalTotal)}.` : ''),
        )
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  return (
    <ModalBase titulo="Registrar salida" onCerrar={onCerrar} onSubmit={enviar}>
      {!resumen ? (
        <p className="mt-4 text-sm text-ink-soft/70">{error ? '' : 'Cargando…'}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft/80">
            <strong className="text-ink">{resumen.inquilino}</strong> en {inmueble.descripcion} desde el {fechaCorta(resumen.fechaIngreso)}
            {resumen.finContrato && <> · contrato hasta el {fechaCorta(resumen.finContrato)}</>}
          </p>
          <div className="mt-5 space-y-4">
            {resumen.deudaTotal > 0 ? (
              <div className={aviso} role="alert">
                <p className="font-semibold">
                  Tiene {resumen.cuentasPendientesInmueble} cuenta(s) sin pagar en este inmueble por {moneda.format(resumen.deudaInmueble)}.
                </p>
                {resumen.cuentasPendientesTotal > resumen.cuentasPendientesInmueble && (
                  <p className="mt-1">En total debe {moneda.format(resumen.deudaTotal)} ({resumen.cuentasPendientesTotal} cuentas).</p>
                )}
                <p className="mt-1 opacity-80">Puedes registrar la salida igual: la deuda sigue en Cartera a su nombre.</p>
              </div>
            ) : (
              <p className={`${caja} border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300`}>
                Está a paz y salvo: no tiene cuentas de cobro pendientes.
              </p>
            )}
            <Campo id="fecha-salida" etiqueta="Fecha de salida">
              <input id="fecha-salida" type="date" required min={resumen.fechaIngreso} max={hoy()} value={fecha} onChange={(e) => cambiarFecha(e.target.value)} className={`${claseInput} w-full`} />
            </Campo>
            <Campo id="observacion" etiqueta="Observación (opcional)">
              <input id="observacion" maxLength={300} placeholder="Ej.: terminó contrato, entregó llaves y paz y salvo de servicios" value={observacion} onChange={(e) => setObservacion(e.target.value)} className={`${claseInput} w-full`} />
            </Campo>
            <div className="rounded-xl border border-line p-4">
              {yaTieneCuenta ? (
                <p className="text-sm text-ink-soft">
                  Ya tiene cuenta de cobro de {nombreMes(periodoSalida)} en este inmueble. Si debe ajustarse a los días ocupados, hazlo desde Cuentas de cobro.
                </p>
              ) : (
                <>
                  <label className="flex items-center gap-2 text-sm font-medium text-ink">
                    <input type="checkbox" checked={cuentaFinal} onChange={(e) => setCuentaFinal(e.target.checked)} className="h-4 w-4 accent-primary" />
                    Generar la última cuenta de cobro ({nombreMes(periodoSalida)})
                  </label>
                  {cuentaFinal && (
                    <div className="mt-3 space-y-3">
                      <Campo id="dias" etiqueta="Días a cobrar" ayuda={`Canon ÷ 30 × días = ${moneda.format(valorCuenta || 0)}`}>
                        <input id="dias" type="number" required min={1} max={30} value={dias} onChange={(e) => setDias(e.target.value)} className={`${claseInput} w-full`} />
                      </Campo>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} className="h-4 w-4 accent-primary" />
                        Sumar el % de administración
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
      <MensajeError texto={error} />
      <div className="mt-6 flex justify-end gap-3">
        <Boton type="button" variante="suave" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={guardando || !resumen}>{guardando ? 'Guardando…' : 'Registrar salida'}</Boton>
      </div>
    </ModalBase>
  )
}

export function ModalContrato({ inmueble, onCerrar, onListo }) {
  const [fechaIngreso, setFechaIngreso] = useState(inmueble.fechaIngreso ?? hoy())
  const [finContrato, setFinContrato] = useState(inmueble.finContrato ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      setGuardando(true)
      try {
        await api(`/api/ocupaciones/${inmueble.ocupacionId}`, { method: 'PUT', body: { fechaIngreso, finContrato: finContrato || null } })
        onListo(`Contrato de ${inmueble.inquilinoNombre} actualizado.`)
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  return (
    <ModalBase titulo="Fechas del contrato" onCerrar={onCerrar} onSubmit={enviar}>
      <p className="mt-1 text-sm text-ink-soft/80">{inmueble.inquilinoNombre} · {inmueble.descripcion}</p>
      <div className="mt-5 space-y-4">
        <Campo id="fecha-ingreso" etiqueta="Fecha de ingreso">
          <input id="fecha-ingreso" type="date" required value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} className={`${claseInput} w-full`} />
        </Campo>
        <FinContrato inicio={fechaIngreso} valor={finContrato} onCambio={setFinContrato} />
        <p className="text-xs text-ink-soft/70">Para una renovación, cambia el fin del contrato a la nueva fecha.</p>
      </div>
      <MensajeError texto={error} />
      <div className="mt-6 flex justify-end gap-3">
        <Boton type="button" variante="suave" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Boton>
      </div>
    </ModalBase>
  )
}

export function ModalHistorial({ inmueble, onCerrar }) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/api/inmuebles/${inmueble.id}/ocupaciones`).then(setFilas).catch((e) => setError(e.message))
  }, [inmueble.id])

  return (
    <ModalBase titulo="Historial de inquilinos" onCerrar={onCerrar} onSubmit={(e) => { e.preventDefault(); onCerrar() }}>
      <p className="mt-1 text-sm text-ink-soft/80">{inmueble.descripcion} · {inmueble.direccion}</p>
      <div className="mt-5">
        {!filas && !error && <p className="text-sm text-ink-soft/70">Cargando…</p>}
        {filas?.length === 0 && <p className="text-sm text-ink-soft/70">Este inmueble aún no ha tenido inquilinos.</p>}
        {filas?.length > 0 && (
          <ol className="space-y-3">
            {filas.map((o) => (
              <li key={o.id} className="rounded-xl border border-line px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{o.inquilino}</span>
                  {o.fechaSalida ? (
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-medium text-ink-soft">Salió</span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Actual</span>
                  )}
                </div>
                <p className="mt-1 text-ink-soft">
                  {fechaCorta(o.fechaIngreso)} → {o.fechaSalida ? fechaCorta(o.fechaSalida) : 'hoy'}
                  {o.finContrato && <span className="text-ink-soft/70"> · contrato hasta {fechaCorta(o.finContrato)}</span>}
                </p>
                {o.observacion && <p className="mt-1 text-xs text-ink-soft/80">{o.observacion}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
      <MensajeError texto={error} />
      <div className="mt-6 flex justify-end">
        <Boton type="submit" variante="suave">Cerrar</Boton>
      </div>
    </ModalBase>
  )
}
