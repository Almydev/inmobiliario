package co.inmobiliaria360.service;

import co.inmobiliaria360.config.EmpresaProps;
import co.inmobiliaria360.domain.CuentaCobro;
import co.inmobiliaria360.domain.EstadoDocumento;
import co.inmobiliaria360.domain.Inmueble;
import co.inmobiliaria360.domain.Inquilino;
import co.inmobiliaria360.domain.MedioPago;
import co.inmobiliaria360.domain.MovimientoBanco;
import co.inmobiliaria360.domain.ReciboCaja;
import co.inmobiliaria360.repository.CuentaCobroRepository;
import co.inmobiliaria360.repository.InmuebleRepository;
import co.inmobiliaria360.repository.MovimientoBancoRepository;
import co.inmobiliaria360.repository.ReciboCajaRepository;
import co.inmobiliaria360.util.NombreArchivo;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.format.TextStyle;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CuentaCobroService {

    public record ResultadoMes(int creadas, int omitidas) {}

    private final CuentaCobroRepository cuentas;
    private final InmuebleRepository inmuebles;
    private final MovimientoBancoRepository movimientos;
    private final ReciboCajaRepository recibos;
    private final PdfService pdf;
    private final MailService mail;
    private final EmpresaProps empresa;
    private final Set<Long> enviando = ConcurrentHashMap.newKeySet();

    public CuentaCobroService(CuentaCobroRepository cuentas, InmuebleRepository inmuebles,
                              MovimientoBancoRepository movimientos, ReciboCajaRepository recibos,
                              PdfService pdf, MailService mail, EmpresaProps empresa) {
        this.cuentas = cuentas;
        this.inmuebles = inmuebles;
        this.movimientos = movimientos;
        this.recibos = recibos;
        this.pdf = pdf;
        this.mail = mail;
        this.empresa = empresa;
    }

    @Transactional
    public CuentaCobro generar(Long inmuebleId, String periodo, boolean aplicarAdministracion,
                               BigDecimal otros, String concepto) {
        return generar(inmuebleId, periodo, aplicarAdministracion, otros, concepto, null);
    }

    /** Cuenta de cobro al inquilino actual del inmueble. `dias` (1 a 30, por defecto 30) permite el cobro proporcional. */
    @Transactional
    public CuentaCobro generar(Long inmuebleId, String periodo, boolean aplicarAdministracion,
                               BigDecimal otros, String concepto, Integer dias) {
        var inmueble = inmuebles.findById(inmuebleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "El inmueble no existe"));
        if (inmueble.getInquilino() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inmueble no tiene inquilino asignado");
        }
        return crear(inmueble, inmueble.getInquilino(), periodo, aplicarAdministracion, otros, concepto, dias);
    }

    /**
     * Crea la cuenta para un inquilino dado (el actual, o el que sale al registrar su salida).
     * Valor del arriendo = canon / 30 x dias; la administracion se calcula sobre ese valor.
     */
    CuentaCobro crear(Inmueble inmueble, Inquilino inquilino, String periodo, boolean aplicarAdministracion,
                      BigDecimal otros, String concepto, Integer dias) {
        YearMonth ym = parsePeriodo(periodo);
        int d = dias == null ? 30 : dias;
        if (d < 1 || d > 30) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Los días a cobrar deben estar entre 1 y 30");
        }
        if (cuentas.existsByInmuebleIdAndPeriodoAndInquilinoId(inmueble.getId(), periodo, inquilino.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, yaExiste(inquilino, periodo));
        }

        BigDecimal arriendo = d == 30
                ? inmueble.getCanon()
                : inmueble.getCanon().multiply(BigDecimal.valueOf(d)).divide(BigDecimal.valueOf(30), 0, RoundingMode.HALF_UP);
        BigDecimal admin = aplicarAdministracion
                ? arriendo.multiply(inmueble.getPctAdminCobro()).divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal otrosValor = otros == null ? BigDecimal.ZERO : otros;

        CuentaCobro c = new CuentaCobro();
        c.setConsecutivo(cuentas.siguienteConsecutivo());
        c.setFecha(LocalDate.now());
        c.setPeriodo(periodo);
        c.setInmueble(inmueble);
        c.setInquilino(inquilino);
        c.setPropietario(inmueble.getPropietario());
        c.setDias(d);
        c.setConcepto(concepto == null || concepto.isBlank() ? conceptoPorDefecto(ym, d) : concepto.trim());
        c.setValorArriendo(arriendo);
        c.setValorAdministracion(admin);
        c.setOtros(otrosValor);
        c.setReteFuente(BigDecimal.ZERO);
        c.setTotal(arriendo.add(admin).add(otrosValor));
        try {
            return cuentas.save(c);
        } catch (DataIntegrityViolationException e) {
            // Otro clic u otra pestaña la creó en el mismo instante (índice único inmueble + periodo + inquilino)
            throw new ResponseStatusException(HttpStatus.CONFLICT, yaExiste(inquilino, periodo));
        }
    }

    private static String yaExiste(Inquilino inquilino, String periodo) {
        return "Ya existe una cuenta de cobro de este inmueble para " + periodo + " a nombre de " + inquilino.getNombre();
    }

    @Transactional
    public ResultadoMes generarMes(String periodo) {
        parsePeriodo(periodo);
        int creadas = 0;
        int omitidas = 0;
        for (var i : inmuebles.activosConInquilino()) {
            if (cuentas.existsByInmuebleIdAndPeriodoAndInquilinoId(i.getId(), periodo, i.getInquilino().getId())) {
                omitidas++;
            } else {
                generar(i.getId(), periodo, false, null, null);
                creadas++;
            }
        }
        return new ResultadoMes(creadas, omitidas);
    }

    @Transactional(readOnly = true)
    public CuentaCobro obtener(Long id) {
        return cuentas.detalle(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "La cuenta de cobro no existe"));
    }

    public byte[] pdf(Long id) {
        return pdf.cuentaCobro(obtener(id));
    }

    /** "Nombre del inquilino - Cuenta de cobro 12.pdf": facil de encontrar al adjuntarlo a mano (WhatsApp, correo). */
    public static String nombreArchivo(CuentaCobro c) {
        return NombreArchivo.pdf(c.getInquilino().getNombre(), "Cuenta de cobro", c.getConsecutivo());
    }

    /** Se compartio por WhatsApp: queda como enviada (no se puede confirmar la entrega, la hace la persona). */
    @Transactional
    public CuentaCobro marcarEnviada(Long id) {
        CuentaCobro c = obtener(id);
        if (c.getEstado() == EstadoDocumento.BORRADOR) c.setEstado(EstadoDocumento.ENVIADO);
        c.setEnviadoEn(LocalDateTime.now());
        return cuentas.save(c);
    }

    /** No es transaccional a proposito: no se retiene una conexion de BD mientras se habla con el servidor SMTP. */
    public CuentaCobro enviar(Long id) {
        if (!enviando.add(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta cuenta de cobro ya se está enviando");
        }
        try {
            return enviarSinGuarda(id);
        } finally {
            enviando.remove(id);
        }
    }

    private CuentaCobro enviarSinGuarda(Long id) {
        CuentaCobro c = obtener(id);
        String para = c.getInquilino().getEmail();
        if (para == null || para.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inquilino no tiene correo registrado");
        }
        String asunto = "Cuenta de cobro No. " + c.getConsecutivo() + " - " + c.getPeriodo();
        String cuerpo = "Cordial saludo, " + limpiar(c.getInquilino().getNombre()) + ".\n\n"
                + "Adjuntamos su cuenta de cobro No. " + c.getConsecutivo() + " correspondiente a " + c.getPeriodo() + ".\n\n"
                + "Cualquier inquietud, escríbanos a " + empresa.email() + ".\n\n" + empresa.nombre();
        mail.enviarConAdjunto(para, asunto, cuerpo, nombreArchivo(c), pdf.cuentaCobro(c));

        if (c.getEstado() == EstadoDocumento.BORRADOR) c.setEstado(EstadoDocumento.ENVIADO);
        c.setEnviadoEn(LocalDateTime.now());
        return cuentas.save(c);
    }

    /** Pago recibido hoy por banco. */
    @Transactional
    public CuentaCobro pagar(Long id) {
        return registrarPago(id, null, MedioPago.BANCO, null).getCuentaCobro();
    }

    /**
     * Registra el pago del inquilino con un recibo de caja. La fecha es la del pago real (puede ser anterior a hoy,
     * nunca futura) y el medio dice si el ingreso entra al banco o a la caja de efectivo.
     */
    @Transactional
    public ReciboCaja registrarPago(Long id, LocalDate fechaPago, MedioPago medio, String observaciones) {
        LocalDate hoy = LocalDate.now();
        LocalDate fecha = fechaPago == null ? hoy : fechaPago;
        if (fecha.isAfter(hoy)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha del pago no puede ser futura");
        }
        MedioPago m0 = medio == null ? MedioPago.BANCO : medio;
        // Actualizacion atomica: si dos clics llegan a la vez, solo uno cambia la fila; el otro recibe 409.
        if (cuentas.marcarPagada(id, fecha.atStartOfDay()) == 0) {
            obtener(id); // 404 si no existe
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La cuenta de cobro ya está pagada");
        }
        CuentaCobro c = obtener(id);

        ReciboCaja r = new ReciboCaja();
        r.setConsecutivo(recibos.siguienteConsecutivo());
        r.setFecha(fecha);
        r.setCuentaCobro(c);
        r.setValor(c.getTotal());
        r.setMedio(m0);
        r.setObservaciones(observaciones == null || observaciones.isBlank() ? null : observaciones.trim());
        r = recibos.save(r);

        MovimientoBanco m = new MovimientoBanco();
        m.setFecha(fecha);
        m.setMedio(m0);
        m.setConcepto("recibo de caja " + r.getConsecutivo() + " - pago de arriendo " + c.getInmueble().getDescripcion()
                + " (" + c.getInquilino().getNombre() + ")");
        m.setIngreso(c.getTotal());
        m.setAdministracion(c.getValorAdministracion());
        m.setCuentaCobro(c);
        movimientos.save(m);
        return r;
    }

    static YearMonth parsePeriodo(String periodo) {
        try {
            return YearMonth.parse(periodo);
        } catch (DateTimeParseException | NullPointerException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El periodo debe tener formato AAAA-MM");
        }
    }

    static String conceptoPorDefecto(YearMonth ym) {
        return conceptoPorDefecto(ym, 30);
    }

    static String conceptoPorDefecto(YearMonth ym, int dias) {
        String mes = ym.getMonth().getDisplayName(TextStyle.FULL, Locale.forLanguageTag("es-CO")).toUpperCase(Locale.ROOT);
        String base = "PAGO DE ARRENDAMIENTO DEL MES DE " + mes + " DE " + ym.getYear();
        return dias == 30 ? base : base + " (" + dias + (dias == 1 ? " DÍA)" : " DÍAS)");
    }

    private static String limpiar(String s) {
        return s == null ? "" : s.replaceAll("[\\r\\n]+", " ");
    }
}
