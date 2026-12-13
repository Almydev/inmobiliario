package co.inmobiliaria360.service;

import co.inmobiliaria360.domain.CuentaCobro;
import co.inmobiliaria360.domain.Inmueble;
import co.inmobiliaria360.domain.Ocupacion;
import co.inmobiliaria360.repository.CuentaCobroRepository;
import co.inmobiliaria360.repository.InmuebleRepository;
import co.inmobiliaria360.repository.InquilinoRepository;
import co.inmobiliaria360.repository.OcupacionRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Entrada y salida de inquilinos de un inmueble. Cada asignacion abre una ocupacion (fecha de ingreso y fin del
 * contrato); la salida la cierra y deja el inmueble disponible. El inmueble guarda ademas su inquilino actual,
 * que es el que usan las cuentas de cobro del mes.
 */
@Service
public class OcupacionService {

    /** Lo que hay que saber antes de registrar la salida. */
    public record ResumenSalida(Long ocupacionId, Long inquilinoId, String inquilino, LocalDate fechaIngreso,
                                LocalDate finContrato, int cuentasPendientesInmueble, BigDecimal deudaInmueble,
                                int cuentasPendientesTotal, BigDecimal deudaTotal, List<String> periodosConCuenta) {}

    public record ResultadoSalida(Ocupacion ocupacion, CuentaCobro cuentaFinal) {}

    private final OcupacionRepository ocupaciones;
    private final InmuebleRepository inmuebles;
    private final InquilinoRepository inquilinos;
    private final CuentaCobroRepository cuentas;
    private final CuentaCobroService cuentaService;
    private final Clock reloj;

    public OcupacionService(OcupacionRepository ocupaciones, InmuebleRepository inmuebles, InquilinoRepository inquilinos,
                            CuentaCobroRepository cuentas, CuentaCobroService cuentaService, Clock reloj) {
        this.ocupaciones = ocupaciones;
        this.inmuebles = inmuebles;
        this.inquilinos = inquilinos;
        this.cuentas = cuentas;
        this.cuentaService = cuentaService;
        this.reloj = reloj;
    }

    /**
     * Asigna un inquilino a un inmueble disponible. Si el inquilino ya ocupa otros inmuebles se exige
     * `confirmar` = true: el colaborador debe haber visto la advertencia.
     */
    @Transactional
    public Ocupacion asignar(Long inmuebleId, Long inquilinoId, LocalDate fechaIngreso, LocalDate finContrato, boolean confirmar) {
        Inmueble inmueble = inmuebles.paraActualizar(inmuebleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "El inmueble no existe"));
        if (!inmueble.isActivo()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inmueble está inactivo");
        }
        if (inmueble.getInquilino() != null || ocupaciones.abiertaDe(inmuebleId).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "El inmueble ya tiene inquilino. Registra primero la salida del inquilino actual.");
        }
        var inquilino = inquilinos.findById(inquilinoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inquilino no existe"));
        if (!inquilino.isActivo()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inquilino está inactivo");
        }
        validarFechas(fechaIngreso, finContrato);
        ocupaciones.ultimaSalida(inmuebleId).ifPresent(salida -> {
            if (fechaIngreso.isBefore(salida)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "La fecha de ingreso no puede ser anterior a la última salida registrada (" + salida + ")");
            }
        });
        var otros = ocupaciones.abiertasDeInquilino(inquilinoId);
        if (!otros.isEmpty() && !confirmar) {
            String lista = otros.stream().map(o -> o.getInmueble().getDescripcion()).collect(Collectors.joining(", "));
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    inquilino.getNombre() + " ya ocupa: " + lista + ". Confirma que quieres asignarle también este inmueble.");
        }

        Ocupacion o = new Ocupacion();
        o.setInmueble(inmueble);
        o.setInquilino(inquilino);
        o.setFechaIngreso(fechaIngreso);
        o.setFinContrato(finContrato);
        inmueble.setInquilino(inquilino);
        inmuebles.save(inmueble);
        return ocupaciones.save(o);
    }

    @Transactional(readOnly = true)
    public ResumenSalida resumenSalida(Long inmuebleId) {
        Ocupacion o = abierta(inmuebleId);
        var pendientes = cuentas.pendientesDeInquilino(o.getInquilino().getId());
        var delInmueble = pendientes.stream().filter(c -> c.getInmueble().getId().equals(inmuebleId)).toList();
        List<String> periodos = cuentas.periodosDe(inmuebleId, o.getInquilino().getId());
        return new ResumenSalida(o.getId(), o.getInquilino().getId(), o.getInquilino().getNombre(),
                o.getFechaIngreso(), o.getFinContrato(),
                delInmueble.size(), suma(delInmueble), pendientes.size(), suma(pendientes), periodos);
    }

    /**
     * Registra la salida: cierra la ocupacion y deja el inmueble disponible. Si se indican dias, genera antes la
     * ultima cuenta de cobro (proporcional) del mes de salida a nombre del inquilino que sale.
     */
    @Transactional
    public ResultadoSalida registrarSalida(Long inmuebleId, LocalDate fechaSalida, String observacion,
                                           Integer diasCuentaFinal, boolean aplicarAdministracion) {
        Inmueble inmueble = inmuebles.paraActualizar(inmuebleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "El inmueble no existe"));
        Ocupacion o = abierta(inmuebleId);
        if (fechaSalida == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica la fecha de salida");
        }
        if (fechaSalida.isAfter(LocalDate.now(reloj))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha de salida no puede ser futura");
        }
        if (fechaSalida.isBefore(o.getFechaIngreso())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La fecha de salida no puede ser anterior a la de ingreso (" + o.getFechaIngreso() + ")");
        }

        CuentaCobro cuentaFinal = null;
        if (diasCuentaFinal != null) {
            cuentaFinal = cuentaService.crear(inmueble, o.getInquilino(), YearMonth.from(fechaSalida).toString(),
                    aplicarAdministracion, null, null, diasCuentaFinal);
        }

        o.setFechaSalida(fechaSalida);
        o.setObservacion(observacion == null || observacion.isBlank() ? null : observacion.trim());
        inmueble.setInquilino(null);
        inmuebles.save(inmueble);
        return new ResultadoSalida(ocupaciones.save(o), cuentaFinal);
    }

    /** Corrige la fecha de ingreso o renueva / cambia el fin del contrato. */
    @Transactional
    public Ocupacion cambiarContrato(Long ocupacionId, LocalDate fechaIngreso, LocalDate finContrato) {
        Ocupacion o = ocupaciones.findById(ocupacionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "La ocupación no existe"));
        validarFechas(fechaIngreso, finContrato);
        if (o.getFechaSalida() != null && o.getFechaSalida().isBefore(fechaIngreso)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha de ingreso no puede ser posterior a la salida");
        }
        o.setFechaIngreso(fechaIngreso);
        o.setFinContrato(finContrato);
        return ocupaciones.save(o);
    }

    private Ocupacion abierta(Long inmuebleId) {
        return ocupaciones.abiertaDe(inmuebleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "El inmueble no tiene inquilino asignado"));
    }

    private static void validarFechas(LocalDate fechaIngreso, LocalDate finContrato) {
        if (fechaIngreso == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica la fecha de ingreso");
        }
        if (finContrato != null && finContrato.isBefore(fechaIngreso)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El fin del contrato no puede ser anterior al ingreso");
        }
    }

    private static BigDecimal suma(List<CuentaCobro> lista) {
        return lista.stream().map(CuentaCobro::getTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
