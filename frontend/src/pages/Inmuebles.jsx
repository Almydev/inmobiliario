import { useCallback, useEffect, useState } from 'react'
import CrudPage from '../components/CrudPage'
import { ModalAsignar, ModalContrato, ModalHistorial, ModalSalida } from '../components/Ocupacion'
import { diasHasta, fechaCorta } from '../lib'

const campos = [
  { nombre: 'descripcion', etiqueta: 'Nombre del inmueble', requerido: true, ancho: 'completo' },
  { nombre: 'direccion', etiqueta: 'Dirección', requerido: true },
  { nombre: 'ciudad', etiqueta: 'Ciudad' },
  { nombre: 'propietarioId', etiqueta: 'Propietario', tipo: 'select', fuente: '/api/propietarios', requerido: true, ancho: 'completo' },
  { nombre: 'canon', etiqueta: 'Canon mensual (COP)', tipo: 'number', requerido: true, ancho: 'completo' },
  { nombre: 'pctAdminCobro', etiqueta: '% administración (cuenta de cobro)', tipo: 'number', porDefecto: 20 },
  { nombre: 'pctAdminEgreso', etiqueta: '% administración (egreso)', tipo: 'number', porDefecto: 10 },
]

/** Estado del contrato: vencido o por vencer en los proximos 30 dias. */
function alertaContrato(f) {
  const d = diasHasta(f.finContrato)
  if (d === null || !f.inquilinoId) return null
  if (d < 0) return { texto: 'Contrato vencido', clase: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300' }
  if (d <= 30) return { texto: d === 0 ? 'Vence hoy' : `Vence en ${d} día${d === 1 ? '' : 's'}`, clase: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' }
  return null
}

function ocupante(f) {
  if (!f.inquilinoId) {
    return <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">Disponible</span>
  }
  const alerta = alertaContrato(f)
  return (
    <>
      <span className="font-medium text-ink">{f.inquilinoNombre}</span>
      <span className="block text-xs text-ink-soft/70">
        {f.fechaIngreso ? `Desde ${fechaCorta(f.fechaIngreso)}` : 'Sin fecha de ingreso'}
        {f.finContrato && ` · hasta ${fechaCorta(f.finContrato)}`}
      </span>
      {alerta && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${alerta.clase}`}>{alerta.texto}</span>}
    </>
  )
}

const columnas = [
  { nombre: 'descripcion', etiqueta: 'Inmueble', secundario: 'direccion' },
  { nombre: 'propietarioNombre', etiqueta: 'Propietario' },
  { nombre: 'inquilinoNombre', etiqueta: 'Inquilino', render: ocupante },
  { nombre: 'canon', etiqueta: 'Canon', formato: 'moneda' },
  { nombre: 'pctAdminEgreso', etiqueta: 'Admin. egreso', formato: 'porcentaje' },
]

const filtros = [
  { id: 'todos', texto: 'Todos' },
  { id: 'ocupados', texto: 'Ocupados', prueba: (f) => Boolean(f.inquilinoId) },
  { id: 'disponibles', texto: 'Disponibles', prueba: (f) => f.activo && !f.inquilinoId },
  { id: 'contrato', texto: 'Contrato por vencer', prueba: (f) => Boolean(alertaContrato(f)) },
]

const MODALES = { asignar: ModalAsignar, salida: ModalSalida, contrato: ModalContrato, historial: ModalHistorial }
const accion = 'transition hover:text-ink disabled:opacity-50'

export default function Inmuebles() {
  const [abierto, setAbierto] = useState(null) // { tipo, fila, recargar }
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    if (!mensaje) return undefined
    const t = setTimeout(() => setMensaje(''), 7000)
    return () => clearTimeout(t)
  }, [mensaje])

  const cerrar = useCallback(() => setAbierto(null), [])
  const listo = (texto) => {
    abierto.recargar()
    setAbierto(null)
    setMensaje(texto)
  }

  const acciones = (f, recargar) => {
    const abrir = (tipo) => () => setAbierto({ tipo, fila: f, recargar })
    return (
      <>
        {f.inquilinoId ? (
          <>
            <button onClick={abrir('salida')} className="text-amber-700 transition hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300">Registrar salida</button>
            {f.ocupacionId && <button onClick={abrir('contrato')} className={`text-ink-soft ${accion}`}>Contrato</button>}
          </>
        ) : (
          f.activo && <button onClick={abrir('asignar')} className="text-emerald-700 transition hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300">Asignar inquilino</button>
        )}
        <button onClick={abrir('historial')} className={`text-ink-soft ${accion}`}>Historial</button>
      </>
    )
  }

  const Modal = abierto && MODALES[abierto.tipo]
  return (
    <>
      <CrudPage
        titulo="Inmuebles"
        singular="inmueble"
        descripcion="Cada inmueble une un propietario, su inquilino actual y el canon. Asigna el inquilino al llegar y registra su salida cuando entregue."
        endpoint="/api/inmuebles"
        campos={campos}
        columnas={columnas}
        acciones={acciones}
        filtros={filtros}
        busqueda="Buscar por inmueble, dirección, propietario o inquilino…"
      />
      {Modal && <Modal inmueble={abierto.fila} onCerrar={cerrar} onListo={listo} />}
      {mensaje && (
        <div role="status" className="fixed bottom-6 right-6 z-40 max-w-sm animate-rise rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-lg dark:border-emerald-500/30 dark:bg-emerald-950 dark:text-emerald-200">
          {mensaje}
          <button onClick={() => setMensaje('')} className="ml-3 font-medium underline-offset-2 hover:underline">Cerrar</button>
        </div>
      )}
    </>
  )
}
