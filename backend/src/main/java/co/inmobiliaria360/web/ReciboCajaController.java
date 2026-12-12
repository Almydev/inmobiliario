package co.inmobiliaria360.web;

import co.inmobiliaria360.domain.MedioPago;
import co.inmobiliaria360.domain.ReciboCaja;
import co.inmobiliaria360.repository.ReciboCajaRepository;
import co.inmobiliaria360.service.CuentaCobroService;
import co.inmobiliaria360.service.PdfService;
import co.inmobiliaria360.util.NombreArchivo;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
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

/** Recibos de caja: los ingresos recibidos de los inquilinos (por banco o en efectivo). */
@Validated
@RestController
@RequestMapping("/api/recibos-caja")
public class ReciboCajaController {

    public record NuevoRequest(@NotNull Long cuentaCobroId, LocalDate fecha, MedioPago medio,
                               @Size(max = 300) String observaciones) {}

    public record ReciboDto(Long id, Long consecutivo, LocalDate fecha, String medio, BigDecimal valor, String observaciones,
                            Long cuentaCobroId, Long cuentaConsecutivo, String periodo, String inquilino, String inmueble) {
        static ReciboDto de(ReciboCaja r) {
            var c = r.getCuentaCobro();
            return new ReciboDto(r.getId(), r.getConsecutivo(), r.getFecha(), r.getMedio().name(), r.getValor(),
                    r.getObservaciones(), c.getId(), c.getConsecutivo(), c.getPeriodo(), c.getInquilino().getNombre(),
                    c.getInmueble().getDescripcion());
        }
    }

    private final ReciboCajaRepository repo;
    private final CuentaCobroService cuentas;
    private final PdfService pdf;

    public ReciboCajaController(ReciboCajaRepository repo, CuentaCobroService cuentas, PdfService pdf) {
        this.repo = repo;
        this.cuentas = cuentas;
        this.pdf = pdf;
    }

    /** Recibos del mes (segun la fecha del pago). */
    @GetMapping
    @Transactional(readOnly = true)
    public List<ReciboDto> listar(@RequestParam(defaultValue = "") String q,
                                  @RequestParam @Pattern(regexp = "^\\d{4}-(0[1-9]|1[0-2])$", message = "debe tener formato AAAA-MM") String periodo) {
        YearMonth ym = YearMonth.parse(periodo);
        return repo.buscar(q.trim(), ym.atDay(1), ym.atEndOfMonth()).stream().map(ReciboDto::de).toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<ReciboDto> crear(@Valid @RequestBody NuevoRequest r) {
        var recibo = cuentas.registrarPago(r.cuentaCobroId(), r.fecha(), r.medio(), r.observaciones());
        return ResponseEntity.status(HttpStatus.CREATED).body(ReciboDto.de(recibo));
    }

    @GetMapping("/{id}/pdf")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        ReciboCaja r = repo.detalle(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "El recibo de caja no existe"));
        String nombre = NombreArchivo.pdf(r.getCuentaCobro().getInquilino().getNombre(), "Recibo de caja", r.getConsecutivo());
        return Archivos.pdf(pdf.reciboCaja(r), nombre);
    }
}
