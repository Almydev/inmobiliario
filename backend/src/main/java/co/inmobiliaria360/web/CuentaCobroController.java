package co.inmobiliaria360.web;

import co.inmobiliaria360.domain.CuentaCobro;
import co.inmobiliaria360.domain.MedioPago;
import co.inmobiliaria360.domain.ReciboCaja;
import co.inmobiliaria360.repository.CuentaCobroRepository;
import co.inmobiliaria360.repository.ReciboCajaRepository;
import co.inmobiliaria360.service.CuentaCobroService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@Validated
@RestController
@RequestMapping("/api/cuentas-cobro")
public class CuentaCobroController {

    private static final String PERIODO = "^\\d{4}-(0[1-9]|1[0-2])$";

    public record GenerarRequest(@NotNull Long inmuebleId,
                                 @NotNull @Pattern(regexp = PERIODO, message = "debe tener formato AAAA-MM") String periodo,
                                 Boolean aplicarAdministracion,
                                 @DecimalMin("0.0") BigDecimal otros,
                                 @Size(max = 300) String concepto,
                                 @Min(1) @Max(30) Integer dias) {}

    public record PeriodoRequest(@NotNull @Pattern(regexp = PERIODO, message = "debe tener formato AAAA-MM") String periodo) {}

    public record LoteRequest(@NotEmpty @Size(max = 100, message = "máximo 100 documentos por envío") List<Long> ids) {}

    public record ResultadoEnvio(Long id, boolean ok, String mensaje) {}

    /** Pago del inquilino: fecha real del pago (por defecto hoy) y medio (banco o efectivo). */
    public record PagoRequest(LocalDate fecha, MedioPago medio, @Size(max = 300) String observaciones) {}

    public record CuentaCobroDto(Long id, Long consecutivo, LocalDate fecha, String periodo,
                                 Long inmuebleId, String inmueble, Long inquilinoId, String inquilino, String inquilinoEmail,
                                 String inquilinoTelefono, String propietario, String concepto, BigDecimal valorArriendo,
                                 BigDecimal valorAdministracion, BigDecimal otros, BigDecimal total, String estado,
                                 LocalDateTime enviadoEn, LocalDateTime pagadoEn,
                                 Long reciboId, Long reciboConsecutivo, String medioPago, int dias) {
        static CuentaCobroDto de(CuentaCobro c, ReciboCaja r) {
            return new CuentaCobroDto(c.getId(), c.getConsecutivo(), c.getFecha(), c.getPeriodo(),
                    c.getInmueble().getId(), c.getInmueble().getDescripcion(),
                    c.getInquilino().getId(), c.getInquilino().getNombre(), c.getInquilino().getEmail(),
                    c.getInquilino().getTelefono(), c.getPropietario().getNombre(), c.getConcepto(), c.getValorArriendo(),
                    c.getValorAdministracion(), c.getOtros(), c.getTotal(), c.getEstado().name(), c.getEnviadoEn(), c.getPagadoEn(),
                    r == null ? null : r.getId(), r == null ? null : r.getConsecutivo(), r == null ? null : r.getMedio().name(), c.getDias());
        }
    }

    private final CuentaCobroService servicio;
    private final CuentaCobroRepository repo;
    private final ReciboCajaRepository recibos;

    public CuentaCobroController(CuentaCobroService servicio, CuentaCobroRepository repo, ReciboCajaRepository recibos) {
        this.servicio = servicio;
        this.repo = repo;
        this.recibos = recibos;
    }

    private CuentaCobroDto dto(CuentaCobro c) {
        ReciboCaja r = c.getEstado() == co.inmobiliaria360.domain.EstadoDocumento.PAGADO
                ? recibos.findByCuentaCobroId(c.getId()).orElse(null) : null;
        return CuentaCobroDto.de(c, r);
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<CuentaCobroDto> listar(@RequestParam(defaultValue = "") String q,
                                       @RequestParam(defaultValue = "") @Pattern(regexp = "^(\\d{4}-(0[1-9]|1[0-2]))?$") String periodo) {
        return repo.buscar(q.trim(), periodo).stream().map(this::dto).toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<CuentaCobroDto> generar(@Valid @RequestBody GenerarRequest r) {
        var c = servicio.generar(r.inmuebleId(), r.periodo(), Boolean.TRUE.equals(r.aplicarAdministracion()), r.otros(), r.concepto(), r.dias());
        return ResponseEntity.status(HttpStatus.CREATED).body(dto(c));
    }

    @PostMapping("/generar-mes")
    public CuentaCobroService.ResultadoMes generarMes(@Valid @RequestBody PeriodoRequest r) {
        return servicio.generarMes(r.periodo());
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        var c = servicio.obtener(id);
        return Archivos.pdf(servicio.pdf(id), CuentaCobroService.nombreArchivo(c));
    }

    @PostMapping("/{id}/enviar")
    public CuentaCobroDto enviar(@PathVariable Long id) {
        return dto(servicio.enviar(id));
    }

    /** La cuenta se compartio por WhatsApp desde el navegador: queda registrada como enviada. */
    @PostMapping("/{id}/whatsapp")
    @Transactional
    public CuentaCobroDto whatsapp(@PathVariable Long id) {
        return dto(servicio.marcarEnviada(id));
    }

    @PostMapping("/enviar-lote")
    public List<ResultadoEnvio> enviarLote(@Valid @RequestBody LoteRequest r) {
        List<ResultadoEnvio> out = new ArrayList<>();
        for (Long id : r.ids().stream().distinct().toList()) {
            try {
                servicio.enviar(id);
                out.add(new ResultadoEnvio(id, true, "Enviada"));
            } catch (ResponseStatusException e) {
                out.add(new ResultadoEnvio(id, false, e.getReason()));
            }
        }
        return out;
    }

    /** Registra el pago con un recibo de caja. Sin cuerpo: pagado hoy por banco. */
    @PostMapping("/{id}/pagar")
    @Transactional
    public CuentaCobroDto pagar(@PathVariable Long id, @Valid @RequestBody(required = false) PagoRequest r) {
        var recibo = r == null ? servicio.registrarPago(id, null, null, null)
                : servicio.registrarPago(id, r.fecha(), r.medio(), r.observaciones());
        return CuentaCobroDto.de(recibo.getCuentaCobro(), recibo);
    }
}
