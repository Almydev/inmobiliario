import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useBloqueo } from '../hooks'

const input =
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-ink outline-none transition focus:border-ink-soft focus:ring-4 focus:ring-ink-soft/15'

const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

function formatear(valor, formato) {
  if (valor === null || valor === undefined || valor === '') return null
  if (formato === 'moneda') return moneda.format(valor)
  if (formato === 'porcentaje') return `${Number(valor)}%`
  return valor
}

function Opciones({ campo, valor, onCambio }) {
  const [opciones, setOpciones] = useState([])
  useEffect(() => {
    api(`${campo.fuente}?q=`).then((filas) => setOpciones(filas.filter((f) => f.activo))).catch(() => {})
  }, [campo.fuente])
  return (
    <select
      id={campo.nombre}
      required={campo.requerido}
      value={valor ?? ''}
      onChange={(e) => onCambio(e.target.value)}
      className={input}
    >
      <option value="">{campo.vacio ?? 'Seleccionar…'}</option>
      {opciones.map((o) => (
        <option key={o.id} value={o.id}>{o.nombre} · {o.documento}</option>
      ))}
    </select>
  )
}

function Formulario({ titulo, campos, inicial, onGuardar, onCerrar }) {
  const [valores, setValores] = useState(inicial)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const bloquear = useBloqueo()

  useEffect(() => {
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const esc = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = previo
      window.removeEventListener('keydown', esc)
    }
  }, [onCerrar])

  function enviar(e) {
    e.preventDefault()
    return bloquear(async () => {
      setError('')
      setGuardando(true)
      try {
        await onGuardar(valores)
      } catch (err) {
        setError(err.message)
        setGuardando(false)
      }
    })
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-950/50 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={onCerrar}
    >
      <form
        onSubmit={enviar}
        onMouseDown={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-xl animate-rise rounded-2xl bg-surface p-6 shadow-2xl sm:p-8"
      >
        <h2 className="font-display text-2xl text-ink">{titulo}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {campos.map((c) => (
            <div key={c.nombre} className={c.ancho === 'completo' ? 'sm:col-span-2' : ''}>
              <label htmlFor={c.nombre} className="mb-1 block text-sm font-medium text-ink">
                {c.etiqueta}
                {c.requerido && <span className="text-red-600"> *</span>}
              </label>
              {c.tipo === 'select' ? (
                <Opciones campo={c} valor={valores[c.nombre]} onCambio={(v) => setValores({ ...valores, [c.nombre]: v })} />
              ) : (
                <input
                  id={c.nombre}
                  type={c.tipo ?? 'text'}
                  min={c.tipo === 'number' ? 0 : undefined}
                  step={c.tipo === 'number' ? 'any' : undefined}
                  required={c.requerido}
                  value={valores[c.nombre] ?? ''}
                  onChange={(e) => setValores({ ...valores, [c.nombre]: e.target.value })}
                  className={input}
                />
              )}
            </div>
          ))}
          {'activo' in inicial && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={Boolean(valores.activo)}
                onChange={(e) => setValores({ ...valores, activo: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
              Activo
            </label>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-xl border border-line px-4 py-2.5 text-sm transition hover:bg-subtle">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition hover:bg-primary-hover disabled:opacity-60"
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

/**
 * Pagina CRUD generica: listado con busqueda, crear y editar en un modal.
 * `campos`: [{ nombre, etiqueta, tipo?, requerido?, ancho? }]
 * `columnas`: [{ nombre, etiqueta, formato?, secundario?, render? }] (secundario: campo que se muestra debajo, en gris;
 *   render(fila): contenido propio de la celda)
 * `acciones(fila, recargar)`: botones extra de cada fila. `filtros`: [{ id, texto, prueba(fila) }] (el primero es el inicial).
 */
export default function CrudPage({
  titulo, singular, descripcion, endpoint, campos, columnas, acciones, filtros,
  busqueda = 'Buscar por nombre o documento…',
}) {
  const [filtro, setFiltro] = useState(filtros?.[0].id)
  const [filas, setFilas] = useState([])
  const [q, setQ] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [editando, setEditando] = useState(null) // null cerrado | {} nuevo | fila existente

  const cargar = useCallback(async () => {
    setError('')
    try {
      setFilas(await api(`${endpoint}?q=${encodeURIComponent(q)}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }, [endpoint, q])

  useEffect(() => {
    const t = setTimeout(cargar, 250)
    return () => clearTimeout(t)
  }, [cargar])

  const cerrar = useCallback(() => setEditando(null), [])
  const prueba = filtros?.find((f) => f.id === filtro)?.prueba
  const visibles = prueba ? filas.filter(prueba) : filas

  async function guardar(valores) {
    const esNuevo = !editando.id
    // Los selects y números viajan como número (o null si están vacíos)
    const body = { ...valores }
    for (const c of campos) {
      if (c.tipo === 'select' || c.tipo === 'number') body[c.nombre] = body[c.nombre] === '' || body[c.nombre] == null ? null : Number(body[c.nombre])
    }
    await api(esNuevo ? endpoint : `${endpoint}/${editando.id}`, { method: esNuevo ? 'POST' : 'PUT', body })
    setEditando(null)
    cargar()
  }

  const inicial = editando?.id
    ? { ...editando }
    : Object.fromEntries([...campos.map((c) => [c.nombre, c.porDefecto ?? '']), ['activo', true]])

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">{titulo}</h1>
          <p className="mt-1 text-sm text-ink-soft/80">{descripcion}</p>
        </div>
        <button
          onClick={() => setEditando({})}
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-on-primary shadow-lg shadow-primary/15 transition hover:bg-primary-hover"
        >
          + Nuevo {singular}
        </button>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder={busqueda}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${input} max-w-md`}
        />
        {filtros && (
          <div className="flex flex-wrap gap-1 rounded-xl bg-subtle p-1" role="tablist" aria-label="Filtrar">
            {filtros.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${filtro === f.id ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}
              >
                {f.texto}
                <span className="ml-1.5 text-xs text-ink-soft/70">{f.prueba ? filas.filter(f.prueba).length : filas.length}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}

      <div className="mt-4 overflow-x-auto rounded-2xl border border-line/60 bg-surface shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-subtle text-xs uppercase tracking-wider text-ink-soft">
            <tr>
              {columnas.map((c) => (
                <th key={c.nombre} className="px-4 py-3 font-semibold">{c.etiqueta}</th>
              ))}
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {cargando && (
              <tr><td colSpan={columnas.length + 2} className="px-4 py-10 text-center text-ink-soft/70">Cargando…</td></tr>
            )}
            {!cargando && visibles.length === 0 && (
              <tr>
                <td colSpan={columnas.length + 2} className="px-4 py-10 text-center text-ink-soft/70">
                  {q || filas.length > 0 ? 'Sin resultados para esa búsqueda o filtro.' : `Aún no hay registros. Crea el primer ${singular}.`}
                </td>
              </tr>
            )}
            {visibles.map((f) => (
              <tr key={f.id} className="border-t border-line/40 transition hover:bg-page">
                {columnas.map((c) => (
                  <td key={c.nombre} className="px-4 py-3">
                    {c.render ? c.render(f) : formatear(f[c.nombre], c.formato) ?? <span className="text-ink-soft/40">—</span>}
                    {c.secundario && f[c.secundario] && (
                      <span className="block text-xs text-ink-soft/70">{f[c.secundario]}</span>
                    )}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${f.activo ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-subtle text-ink-soft'}`}>
                    {f.activo ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-x-4 whitespace-nowrap text-sm font-medium">
                    {acciones?.(f, cargar)}
                    <button onClick={() => setEditando(f)} className="text-ink-soft transition hover:text-ink">
                      Editar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <Formulario
          key={editando.id ?? 'nuevo'}
          titulo={editando.id ? `Editar ${singular}` : `Nuevo ${singular}`}
          campos={campos}
          inicial={inicial}
          onGuardar={guardar}
          onCerrar={cerrar}
        />
      )}
    </div>
  )
}
