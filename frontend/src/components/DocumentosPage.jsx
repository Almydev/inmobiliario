import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, apiArchivo } from '../api'
import { useBloqueo } from '../hooks'
import { MEDIOS, claseInput, descargar, mesActual, moneda, nombreMes } from '../lib'
import { compartirArchivo, enlaceChat, esMovil, numeroWhatsApp } from '../whatsapp'
import Boton from './Boton'
import { IconoCorreo, IconoWhatsApp } from './Iconos'
import ModalPago from './ModalPago'

/**
 * Pantalla comun de documentos (cuentas de cobro y comprobantes de egreso):
 * listado por mes, generar, ver o descargar el PDF, enviar (uno o en lote), registrar el pago y acciones extra.
 *
 * `cfg`: { titulo, descripcion, base, singular, genero ('f'|'m'), persona, personaEmail, personaEtiqueta,
 *          textoGenerarMes, mensajeGenerarMes(r), Modal, textoNuevo,
 *          pago: { titulo, medios, conObservaciones, exito(fila, r) },
 *          whatsapp?: { telefono: campo, mensaje(fila) },
 *          detallePago?(fila) -> nodo, detalleTotal?(fila) -> nodo,
 *          extras?: [{ texto, visible(fila), Modal }] }
 */
export default function DocumentosPage({ cfg }) {
  const f = cfg.genero === 'f'
  const ESTADOS = {
    BORRADOR: { texto: 'Borrador', clase: 'bg-subtle text-ink-soft' },
    ENVIADO: { texto: f ? 'Enviada' : 'Enviado', clase: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
    PAGADO: { texto: f ? 'Pagada' : 'Pagado', clase: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  }

  const [filas, setFilas] = useState([])
  const [q, setQ] = useState('')
  const [periodo, setPeriodo] = useState(mesActual())
  const [cargando, setCargando] = useState(true)
  const [seleccion, setSeleccion] = useState(() => new Set())
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState(null) // { tipo: 'ok' | 'error', texto }
  const [modal, setModal] = useState(false)
  const [pagando, setPagando] = useState(null) // fila a la que se le registra el pago
  const [extra, setExtra] = useState(null) // { accion, fila }
  const bloquear = useBloqueo()

  const cargar = useCallback(async () => {
    try {
      setFilas(await api(`${cfg.base}?q=${encodeURIComponent(q)}&periodo=${periodo}`))
      setSeleccion(new Set())
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.message })
    } finally {
      setCargando(false)
    }
  }, [cfg.base, q, periodo])

  useEffect(() => {
    const t = setTimeout(cargar, 250)
    return () => clearTimeout(t)
  }, [cargar])

  const cerrarModal = useCallback(() => setModal(false), [])
  const cerrarPago = useCallback(() => setPagando(null), [])
  const cerrarExtra = useCallback(() => setExtra(null), [])

  function accion(fn, exito) {
    return bloquear(async () => {
      setOcupado(true)
      setAviso(null)
      try {
        const r = await fn()
        if (exito) setAviso({ tipo: 'ok', texto: typeof exito === 'function' ? exito(r) : exito })
      } catch (err) {
        if (err?.name !== 'AbortError') setAviso({ tipo: 'error', texto: err.message })
      } finally {
        await cargar() // aun con error se refresca: otro clic o pestaña pudo cambiar el estado
        setOcupado(false)
      }
    })
  }

  async function verPdf(fila) {
    // La pestaña se abre en el mismo clic (si se abre despues de esperar la descarga, el navegador la bloquea)
    const ventana = window.open('', '_blank')
    try {
      const { blob } = await apiArchivo(`${cfg.base}/${fila.id}/pdf`)
      const url = URL.createObjectURL(blob)
      if (ventana) ventana.location.href = url
      else window.open(url, '_blank', 'noopener')
    } catch (err) {
      ventana?.close()
      setAviso({ tipo: 'error', texto: err.message })
    }
  }

  async function descargarPdf(fila) {
    try {
      const { blob, nombre } = await apiArchivo(`${cfg.base}/${fila.id}/pdf`)
      descargar(blob, nombre ?? `${cfg.singular} ${fila.consecutivo}.pdf`)
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.message })
    }
  }

  function enviarWhatsApp(fila) {
    const numero = numeroWhatsApp(fila[cfg.whatsapp.telefono])
    if (!numero) {
      setAviso({ tipo: 'error', texto: `${fila[cfg.persona]} no tiene un celular principal válido. Corrígelo en ${cfg.personaEtiqueta}s.` })
      return undefined
    }
    const texto = cfg.whatsapp.mensaje(fila)
    const movil = esMovil()
    // En el computador la ventana del chat se abre ya, dentro del clic, para que el navegador no la bloquee
    const ventana = movil ? null : window.open('', '_blank')
    return accion(async () => {
      try {
        const { blob, nombre } = await apiArchivo(`${cfg.base}/${fila.id}/pdf`)
        const archivo = new File([blob], nombre ?? `${cfg.singular} ${fila.consecutivo}.pdf`, { type: 'application/pdf' })
        if (movil && (await compartirArchivo(archivo, texto))) {
          await api(`${cfg.base}/${fila.id}/whatsapp`, { method: 'POST' })
          return `No. ${fila.consecutivo} compartida por WhatsApp.`
        }
        descargar(blob, archivo.name)
        if (ventana) ventana.location.href = enlaceChat(numero, texto)
        else window.open(enlaceChat(numero, texto), '_blank', 'noopener')
        await api(`${cfg.base}/${fila.id}/whatsapp`, { method: 'POST' })
        return `Se abrió el chat de WhatsApp de ${fila[cfg.persona]} y se descargó «${archivo.name}». Adjúntalo en el chat para enviarlo.`
      } catch (err) {
        ventana?.close()
        throw err
      }
    }, (m) => m)
  }

  const generarMes = () =>
    accion(() => api(`${cfg.base}/generar-mes`, { method: 'POST', body: { periodo } }), cfg.mensajeGenerarMes)

  const enviar = (fila) =>
    accion(() => api(`${cfg.base}/${fila.id}/enviar`, { method: 'POST' }), `No. ${fila.consecutivo} enviado a ${fila[cfg.personaEmail]}.`)

  async function registrarPago(body) {
    const fila = pagando
    const r = await api(`${cfg.base}/${fila.id}/pagar`, { method: 'POST', body })
    setPagando(null)
    setAviso({ tipo: 'ok', texto: cfg.pago.exito(fila, r) })
    cargar()
  }

  const enviarSeleccion = () =>
    accion(
      () => api(`${cfg.base}/enviar-lote`, { method: 'POST', body: { ids: [...seleccion] } }),
      (res) => {
        const ok = res.filter((r) => r.ok).length
        const fallos = res.filter((r) => !r.ok)
        return `Enviados: ${ok}. ${fallos.length ? `Con error: ${fallos.length} (${fallos[0].mensaje}).` : ''}`
      },
    )

  const pendientes = useMemo(() => filas.filter((x) => x.estado === 'BORRADOR'), [filas])
  const todasMarcadas = pendientes.length > 0 && pendientes.every((x) => seleccion.has(x.id))

  function alternar(id) {
    const n = new Set(seleccion)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setSeleccion(n)
  }

  const total = filas.reduce((s, x) => s + Number(x.total), 0)
  const Modal = cfg.Modal
  const ModalExtra = extra?.accion.Modal
  const boton = 'text-ink-soft transition hover:text-ink disabled:opacity-50'

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">{cfg.titulo}</h1>
          <p className="mt-1 text-sm text-ink-soft/80">{cfg.descripcion}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton variante="suave" onClick={generarMes} disabled={ocupado}>{cfg.textoGenerarMes}</Boton>
          <Boton onClick={() => setModal(true)}>{cfg.textoNuevo}</Boton>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)} aria-label="Mes" className={claseInput} />
        <input type="search" placeholder={`Buscar por ${cfg.personaEtiqueta.toLowerCase()} o inmueble…`} value={q} onChange={(e) => setQ(e.target.value)} className={`${claseInput} min-w-64 flex-1`} />
        {seleccion.size > 0 && (
          <Boton onClick={enviarSeleccion} disabled={ocupado}>
            {ocupado ? 'Enviando…' : `Enviar ${seleccion.size} seleccionad${f ? 'a' : 'o'}${seleccion.size > 1 ? 's' : ''}`}
          </Boton>
        )}
      </div>

      {aviso && (
        <p
          role={aviso.tipo === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-xl border px-4 py-3 text-sm ${aviso.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300' : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'}`}
        >
          {aviso.texto}
        </p>
      )}

      <div className="mt-4 overflow-x-auto rounded-2xl border border-line/60 bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-subtle text-xs uppercase tracking-wider text-ink-soft">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Seleccionar todos los pendientes"
                  checked={todasMarcadas}
                  onChange={() => setSeleccion(todasMarcadas ? new Set() : new Set(pendientes.map((x) => x.id)))}
                  className="h-4 w-4 accent-primary"
                />
              </th>
              <th className="px-4 py-3 font-semibold">N°</th>
              <th className="px-4 py-3 font-semibold">{cfg.personaEtiqueta}</th>
              <th className="px-4 py-3 font-semibold">Inmueble</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={7} className="px-4 py-10 text-center text-ink-soft/70">Cargando…</td></tr>}
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-ink-soft/70">{cfg.textoVacio}</td></tr>
            )}
            {filas.map((fila) => {
              const est = ESTADOS[fila.estado]
              const medio = fila.medioPago && MEDIOS[fila.medioPago]
              return (
                <tr key={fila.id} className="border-t border-line/40 align-top transition hover:bg-page">
                  <td className="px-4 py-3">
                    {fila.estado === 'BORRADOR' && (
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar No. ${fila.consecutivo}`}
                        checked={seleccion.has(fila.id)}
                        onChange={() => alternar(fila.id)}
                        className="h-4 w-4 accent-primary"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">{fila.consecutivo}</td>
                  <td className="px-4 py-3">
                    {fila[cfg.persona]}
                    <span className="block text-xs text-ink-soft/70">{fila[cfg.personaEmail] ?? 'Sin correo'}</span>
                  </td>
                  <td className="px-4 py-3">{fila.inmueble}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {moneda.format(fila.total)}
                    {cfg.detalleTotal?.(fila)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${est.clase}`}>{est.texto}</span>
                      {medio && <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${medio.clase}`}>{medio.texto}</span>}
                    </div>
                    {fila.estado === 'PAGADO' && cfg.detallePago?.(fila)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-medium">
                    <div className="flex items-center justify-end gap-x-4 whitespace-nowrap">
                      <button onClick={() => verPdf(fila)} className={boton}>Ver</button>
                      <button onClick={() => descargarPdf(fila)} className={boton}>Descargar</button>
                      {fila.estado !== 'PAGADO' && (
                        <>
                          <span className="inline-flex items-center gap-1.5">
                            {cfg.whatsapp && (
                              <button
                                onClick={() => enviarWhatsApp(fila)}
                                disabled={ocupado}
                                title="Enviar por WhatsApp"
                                aria-label="Enviar por WhatsApp"
                                className="grid h-8 w-8 place-items-center rounded-full bg-[#25D366]/10 text-[#128C7E] transition hover:bg-[#25D366] hover:text-white disabled:opacity-50 dark:text-[#25D366] dark:hover:text-white"
                              >
                                <IconoWhatsApp />
                              </button>
                            )}
                            <button
                              onClick={() => enviar(fila)}
                              disabled={ocupado}
                              title={fila.estado === 'ENVIADO' ? 'Reenviar por correo' : 'Enviar por correo'}
                              aria-label={fila.estado === 'ENVIADO' ? 'Reenviar por correo' : 'Enviar por correo'}
                              className="grid h-8 w-8 place-items-center rounded-full bg-sky-500/10 text-sky-700 transition hover:bg-sky-600 hover:text-white disabled:opacity-50 dark:text-sky-300 dark:hover:text-white"
                            >
                              <IconoCorreo />
                            </button>
                          </span>
                          {cfg.extras?.filter((a) => a.visible(fila)).map((a) => (
                            <button key={a.texto} onClick={() => setExtra({ accion: a, fila })} disabled={ocupado} className={boton}>{a.texto}</button>
                          ))}
                          <button onClick={() => setPagando(fila)} disabled={ocupado} className="text-emerald-700 transition hover:text-emerald-900 disabled:opacity-50 dark:text-emerald-400 dark:hover:text-emerald-300">
                            Registrar pago
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
          {filas.length > 0 && (
            <tfoot>
              <tr className="border-t border-line bg-page text-sm font-semibold">
                <td colSpan={4} className="px-4 py-3 text-right">Total del listado</td>
                <td className="px-4 py-3 text-right tabular-nums">{moneda.format(total)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {modal && (
        <Modal
          onCerrar={cerrarModal}
          onCreada={() => {
            setModal(false)
            setAviso({ tipo: 'ok', texto: `${cfg.singular} cread${f ? 'a' : 'o'}.` })
            cargar()
          }}
        />
      )}

      {pagando && (
        <ModalPago
          titulo={`${cfg.pago.titulo} · No. ${pagando.consecutivo}`}
          resumen={`${pagando[cfg.persona]} · ${pagando.inmueble} · ${nombreMes(pagando.periodo)} · ${moneda.format(pagando.total)}`}
          medios={cfg.pago.medios}
          conObservaciones={cfg.pago.conObservaciones}
          onConfirmar={registrarPago}
          onCerrar={cerrarPago}
        />
      )}

      {extra && (
        <ModalExtra
          fila={extra.fila}
          onCerrar={cerrarExtra}
          onListo={(texto) => {
            setExtra(null)
            setAviso({ tipo: 'ok', texto })
            cargar()
          }}
        />
      )}
    </div>
  )
}
