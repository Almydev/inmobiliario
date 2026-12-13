import { apiArchivo } from '../api'
import DocumentosPage from '../components/DocumentosPage'
import ModalNuevoDocumento from '../components/ModalNuevoDocumento'
import { MEDIOS_INGRESO, descargar, moneda, nombreMes } from '../lib'

const conInquilino = (i) => Boolean(i.inquilinoId)

function ModalNueva(props) {
  return (
    <ModalNuevoDocumento
      {...props}
      titulo="Nueva cuenta de cobro"
      base="/api/cuentas-cobro"
      filtro={conInquilino}
      etiquetaInmueble={(i, m) => `${i.descripcion} · ${i.inquilinoNombre} · ${m.format(i.canon)}`}
      ayudaVacio="Solo aparecen inmuebles activos con inquilino asignado."
      campos={[
        {
          nombre: 'dias', tipo: 'number', etiqueta: 'Días a cobrar', inicial: 30, min: 1, max: 30,
          ayuda: 'Mes completo = 30. Si el inquilino entró o salió a mitad de mes, pon los días que corresponden: se cobra canon ÷ 30 × días.',
        },
        { nombre: 'aplicarAdministracion', tipo: 'checkbox', etiqueta: 'Sumar el % de administración del inmueble al cobro', inicial: false },
      ]}
    />
  )
}

async function descargarRecibo(fila) {
  const { blob, nombre } = await apiArchivo(`/api/recibos-caja/${fila.reciboId}/pdf`)
  descargar(blob, nombre ?? `Recibo de caja ${fila.reciboConsecutivo}.pdf`)
}

const cfg = {
  titulo: 'Cuentas de cobro',
  descripcion: 'Genera las cuentas del mes, revisa el PDF y envíalas al inquilino por WhatsApp o correo.',
  base: '/api/cuentas-cobro',
  singular: 'Cuenta de cobro',
  genero: 'f',
  persona: 'inquilino',
  personaEmail: 'inquilinoEmail',
  personaEtiqueta: 'Inquilino',
  textoGenerarMes: 'Generar todas del mes',
  textoNuevo: '+ Nueva cuenta',
  textoVacio: 'No hay cuentas de cobro para este mes. Usa “Generar todas del mes”.',
  mensajeGenerarMes: (r) => `Se crearon ${r.creadas} cuentas${r.omitidas ? ` (${r.omitidas} ya existían)` : ''}.`,
  Modal: ModalNueva,
  whatsapp: {
    telefono: 'inquilinoTelefono',
    mensaje: (f) =>
      `Hola ${f.inquilino}, le compartimos la cuenta de cobro No. ${f.consecutivo} del arriendo de ${nombreMes(f.periodo)} ` +
      `(${f.inmueble}) por ${moneda.format(f.total)}. Quedamos atentos. Soluciones Inmobiliarias 360`,
  },
  pago: {
    titulo: 'Recibo de caja',
    medios: MEDIOS_INGRESO,
    conObservaciones: true,
    exito: (f, r) => `Pago de la cuenta No. ${f.consecutivo} registrado con el recibo de caja No. ${r.reciboConsecutivo}.`,
  },
  detalleTotal: (f) =>
    f.dias < 30 && <span className="block text-xs font-normal text-ink-soft/70">Proporcional: {f.dias} día{f.dias === 1 ? '' : 's'}</span>,
  detallePago: (f) =>
    f.reciboId && (
      <button onClick={() => descargarRecibo(f).catch(() => {})} className="mt-1 block text-xs font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline">
        Recibo de caja No. {f.reciboConsecutivo}
      </button>
    ),
}

export default function CuentasCobro() {
  return <DocumentosPage cfg={cfg} />
}
