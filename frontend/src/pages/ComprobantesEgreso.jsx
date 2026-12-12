import DocumentosPage from '../components/DocumentosPage'
import ModalDescuentos from '../components/ModalDescuentos'
import ModalNuevoDocumento from '../components/ModalNuevoDocumento'
import { moneda } from '../lib'

const activos = () => true

function ModalNuevo(props) {
  return (
    <ModalNuevoDocumento
      {...props}
      titulo="Nuevo comprobante de egreso"
      base="/api/comprobantes-egreso"
      filtro={activos}
      etiquetaInmueble={(i, m) => `${i.descripcion} · ${i.propietarioNombre} · ${m.format(i.canon)}`}
      ayudaVacio="Solo aparecen inmuebles activos."
      campos={[
        { nombre: 'dias', tipo: 'number', etiqueta: 'Días a pagar', inicial: 30, min: 1, max: 30, ayuda: 'Con menos de 30 días el valor se prorratea (canon ÷ 30 × días).' },
        { nombre: 'descuentos', tipo: 'descuentos', inicial: [] },
        { nombre: 'imputacionContable', tipo: 'text', etiqueta: 'Imputación contable (opcional)', inicial: '' },
      ]}
    />
  )
}

const cfg = {
  titulo: 'Comprobantes de egreso',
  descripcion: 'Pagos a propietarios: canon menos administración y descuentos por concepto, con PDF y envío por correo.',
  base: '/api/comprobantes-egreso',
  singular: 'Comprobante de egreso',
  genero: 'm',
  persona: 'propietario',
  personaEmail: 'propietarioEmail',
  personaEtiqueta: 'Propietario',
  textoGenerarMes: 'Generar de cuentas pagadas',
  textoNuevo: '+ Nuevo comprobante',
  textoVacio: 'No hay comprobantes para este mes. Cuando se pague una cuenta de cobro, usa “Generar de cuentas pagadas”.',
  mensajeGenerarMes: (r) => `Se crearon ${r.creados} comprobantes${r.omitidos ? ` (${r.omitidos} ya existían)` : ''}.`,
  Modal: ModalNuevo,
  pago: {
    titulo: 'Pago al propietario',
    medios: [
      { valor: 'BANCO', texto: 'Transferencia' },
      { valor: 'EFECTIVO', texto: 'Efectivo (caja)' },
    ],
    exito: (f) => `Pago del comprobante No. ${f.consecutivo} registrado.`,
  },
  extras: [{ texto: 'Descuentos', visible: (f) => f.estado !== 'PAGADO', Modal: ModalDescuentos }],
  detalleTotal: (f) =>
    f.descuentos?.length > 0 && (
      <span className="block text-xs text-ink-soft/70" title={f.descuentos.map((d) => `${d.etiqueta}${d.descripcion ? ` - ${d.descripcion}` : ''}: ${moneda.format(d.valor)}`).join('\n')}>
        {f.descuentos.length} descuento{f.descuentos.length > 1 ? 's' : ''} · −{moneda.format(f.otrosDescuentos)}
      </span>
    ),
}

export default function ComprobantesEgreso() {
  return <DocumentosPage cfg={cfg} />
}
