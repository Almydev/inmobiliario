package co.inmobiliaria360.web;

import co.inmobiliaria360.domain.Ocupacion;
import co.inmobiliaria360.repository.OcupacionRepository;
import co.inmobiliaria360.service.OcupacionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Entrada y salida de inquilinos, historial de cada inmueble y fechas del contrato. */
@RestController
public class OcupacionController {

    public record AsignarRequest(@NotNull Long inquilinoId, @NotNull LocalDate fechaIngreso, LocalDate finContrato,
                                 Boolean confirmar) {}

    public record SalidaRequest(@NotNull LocalDate fecha, @Size(max = 300) String observacion,
                                @Min(1) @Max(30) Integer diasCuentaFinal, Boolean aplicarAdministracion) {}

    public record ContratoRequest(@NotNull LocalDate fechaIngreso, LocalDate finContrato) {}

    public record OcupacionDto(Long id, Long inmuebleId, String inmueble, Long inquilinoId, String inquilino,
                               LocalDate fechaIngreso, LocalDate finContrato, LocalDate fechaSalida, String observacion) {
        static OcupacionDto de(Ocupacion o) {
            return new OcupacionDto(o.getId(), o.getInmueble().getId(), o.getInmueble().getDescripcion(),
                    o.getInquilino().getId(), o.getInquilino().getNombre(),
                    o.getFechaIngreso(), o.getFinContrato(), o.getFechaSalida(), o.getObservacion());
        }
    }

    public record SalidaDto(OcupacionDto ocupacion, Long cuentaFinalId, Long cuentaFinalConsecutivo, BigDecimal cuentaFinalTotal) {}

    private final OcupacionService servicio;
    private final OcupacionRepository ocupaciones;

    public OcupacionController(OcupacionService servicio, OcupacionRepository ocupaciones) {
        this.servicio = servicio;
        this.ocupaciones = ocupaciones;
    }

    @GetMapping("/api/inmuebles/{id}/ocupaciones")
    @Transactional(readOnly = true)
    public List<OcupacionDto> historial(@PathVariable Long id) {
        return ocupaciones.historial(id).stream().map(OcupacionDto::de).toList();
    }

    @PostMapping("/api/inmuebles/{id}/ocupacion")
    @Transactional
    public ResponseEntity<OcupacionDto> asignar(@PathVariable Long id, @Valid @RequestBody AsignarRequest r) {
        var o = servicio.asignar(id, r.inquilinoId(), r.fechaIngreso(), r.finContrato(), Boolean.TRUE.equals(r.confirmar()));
        return ResponseEntity.status(HttpStatus.CREATED).body(OcupacionDto.de(o));
    }

    @GetMapping("/api/inmuebles/{id}/salida")
    public OcupacionService.ResumenSalida resumenSalida(@PathVariable Long id) {
        return servicio.resumenSalida(id);
    }

    @PostMapping("/api/inmuebles/{id}/salida")
    @Transactional
    public SalidaDto registrarSalida(@PathVariable Long id, @Valid @RequestBody SalidaRequest r) {
        var res = servicio.registrarSalida(id, r.fecha(), r.observacion(), r.diasCuentaFinal(),
                Boolean.TRUE.equals(r.aplicarAdministracion()));
        var c = res.cuentaFinal();
        return new SalidaDto(OcupacionDto.de(res.ocupacion()),
                c == null ? null : c.getId(), c == null ? null : c.getConsecutivo(), c == null ? null : c.getTotal());
    }

    @PutMapping("/api/ocupaciones/{id}")
    @Transactional
    public OcupacionDto cambiarContrato(@PathVariable Long id, @Valid @RequestBody ContratoRequest r) {
        return OcupacionDto.de(servicio.cambiarContrato(id, r.fechaIngreso(), r.finContrato()));
    }

    /** Inmuebles que ocupa hoy el inquilino: para advertir antes de asignarle otro. */
    @GetMapping("/api/inquilinos/{id}/ocupaciones")
    @Transactional(readOnly = true)
    public List<OcupacionDto> delInquilino(@PathVariable Long id) {
        return ocupaciones.abiertasDeInquilino(id).stream().map(OcupacionDto::de).toList();
    }
}
