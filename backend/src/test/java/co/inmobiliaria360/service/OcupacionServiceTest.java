package co.inmobiliaria360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import co.inmobiliaria360.PruebaH2;
import co.inmobiliaria360.domain.EstadoDocumento;
import co.inmobiliaria360.domain.Inmueble;
import co.inmobiliaria360.domain.Inquilino;
import co.inmobiliaria360.domain.MedioPago;
import co.inmobiliaria360.domain.Propietario;
import co.inmobiliaria360.repository.ComprobanteEgresoRepository;
import co.inmobiliaria360.repository.CuentaCobroRepository;
import co.inmobiliaria360.repository.InmuebleRepository;
import co.inmobiliaria360.repository.InquilinoRepository;
import co.inmobiliaria360.repository.MovimientoBancoRepository;
import co.inmobiliaria360.repository.OcupacionRepository;
import co.inmobiliaria360.repository.PropietarioRepository;
import co.inmobiliaria360.repository.ReciboCajaRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;

@PruebaH2
class OcupacionServiceTest {

    @Autowired OcupacionService servicio;
    @Autowired CuentaCobroService cuentaService;
    @Autowired ComprobanteEgresoService egresoService;
    @Autowired OcupacionRepository ocupaciones;
    @Autowired CuentaCobroRepository cuentas;
    @Autowired ComprobanteEgresoRepository egresos;
    @Autowired MovimientoBancoRepository movimientos;
    @Autowired ReciboCajaRepository recibos;
    @Autowired InmuebleRepository inmuebles;
    @Autowired PropietarioRepository propietarios;
    @Autowired InquilinoRepository inquilinos;
    @MockitoBean MailService mail;

    private Long apto;
    private Long casa;
    private Long ana;
    private Long luis;
    private int n;

    @BeforeEach
    void datos() {
        movimientos.deleteAll();
        recibos.deleteAll();
        egresos.deleteAll();
        cuentas.deleteAll();
        ocupaciones.deleteAll();
        inmuebles.deleteAll();
        inquilinos.deleteAll();
        propietarios.deleteAll();

        n++;
        var p = new Propietario();
        p.setNombre("Propietario");
        p.setDocumento("OP" + n);
        p = propietarios.save(p);
        ana = inquilino("Ana", "OA" + n);
        luis = inquilino("Luis", "OL" + n);
        apto = inmueble("Apto 101", p);
        casa = inmueble("Casa 2", p);
    }

    private Long inquilino(String nombre, String doc) {
        var i = new Inquilino();
        i.setNombre(nombre);
        i.setDocumento(doc);
        return inquilinos.save(i).getId();
    }

    private Long inmueble(String nombre, Propietario p) {
        var m = new Inmueble();
        m.setDescripcion(nombre);
        m.setDireccion("Calle 1");
        m.setPropietario(p);
        m.setCanon(new BigDecimal("1500000"));
        return inmuebles.save(m).getId();
    }

    private static LocalDate hace(int dias) {
        return LocalDate.now().minusDays(dias);
    }

    @Test
    void asignarDejaElInmuebleOcupadoYNoPermiteOtroInquilino() {
        var o = servicio.asignar(apto, ana, hace(60), hace(60).plusYears(1), false);
        assertNotNull(o.getId());
        assertEquals(ana, inmuebles.findById(apto).orElseThrow().getInquilino().getId());

        var ex = assertThrows(ResponseStatusException.class, () -> servicio.asignar(apto, luis, hace(1), null, true));
        assertEquals(409, ex.getStatusCode().value());
    }

    @Test
    void inquilinoConOtroInmuebleRequiereConfirmacion() {
        servicio.asignar(apto, ana, hace(60), null, false);

        var ex = assertThrows(ResponseStatusException.class, () -> servicio.asignar(casa, ana, hace(5), null, false));
        assertEquals(409, ex.getStatusCode().value());
        assertTrue(ex.getReason().contains("Apto 101"), ex.getReason());
        assertNull(inmuebles.findById(casa).orElseThrow().getInquilino());

        servicio.asignar(casa, ana, hace(5), null, true);
        assertEquals(2, ocupaciones.abiertasDeInquilino(ana).size());
    }

    @Test
    void salidaLiberaElInmuebleGuardaHistorialYGeneraCuentaFinalProporcional() {
        servicio.asignar(apto, ana, hace(90), null, false);
        cuentaService.generar(apto, YearMonth.now().minusMonths(1).toString(), false, null, null); // queda pendiente

        var resumen = servicio.resumenSalida(apto);
        assertEquals(1, resumen.cuentasPendientesInmueble());
        assertEquals(0, new BigDecimal("1500000").compareTo(resumen.deudaInmueble()));

        LocalDate salida = LocalDate.now();
        var r = servicio.registrarSalida(apto, salida, "Entregó llaves", 15, false);
        assertEquals(salida, r.ocupacion().getFechaSalida());
        assertNotNull(r.cuentaFinal());
        assertEquals(15, r.cuentaFinal().getDias());
        assertEquals(0, new BigDecimal("750000").compareTo(r.cuentaFinal().getTotal()));
        assertEquals("Ana", r.cuentaFinal().getInquilino().getNombre());
        assertTrue(r.cuentaFinal().getConcepto().endsWith("(15 DÍAS)"), r.cuentaFinal().getConcepto());

        assertNull(inmuebles.findById(apto).orElseThrow().getInquilino());
        assertTrue(ocupaciones.abiertaDe(apto).isEmpty());
        assertEquals(1, ocupaciones.historial(apto).size());
        // La deuda sigue a nombre de Ana
        assertEquals(2, cuentas.pendientesDeInquilino(ana).size());
    }

    @Test
    void elMismoMesPuedeTenerCuentaDelQueSaleYDelQueEntra() {
        String periodo = YearMonth.now().toString();
        servicio.asignar(apto, ana, hace(400), null, false);
        servicio.registrarSalida(apto, LocalDate.now(), null, 10, false);
        servicio.asignar(apto, luis, LocalDate.now(), null, false);
        var c = cuentaService.generar(apto, periodo, false, null, null, 20);

        assertEquals(0, new BigDecimal("1000000").compareTo(c.getValorArriendo()));
        assertEquals(2, cuentas.findAll().stream().filter(x -> x.getPeriodo().equals(periodo)).count());
        // La del inquilino actual no se puede repetir
        assertThrows(ResponseStatusException.class, () -> cuentaService.generar(apto, periodo, false, null, null));
    }

    @Test
    void elEgresoDelMesSumaLosDiasCobrados() {
        String periodo = YearMonth.now().toString();
        servicio.asignar(apto, ana, hace(400), null, false);
        var c = servicio.registrarSalida(apto, LocalDate.now(), null, 12, false).cuentaFinal();
        cuentaService.registrarPago(c.getId(), LocalDate.now(), MedioPago.BANCO, null);

        var res = egresoService.generarMes(periodo);
        assertEquals(1, res.creados());
        var e = egresos.findAll().getFirst();
        assertEquals(12, e.getDias());
        assertEquals(EstadoDocumento.BORRADOR, e.getEstado());
    }

    @Test
    void validaFechas() {
        assertThrows(ResponseStatusException.class, () -> servicio.asignar(apto, ana, hace(10), hace(20), false));
        servicio.asignar(apto, ana, hace(10), null, false);
        assertThrows(ResponseStatusException.class, () -> servicio.registrarSalida(apto, hace(11), null, null, false));
        assertThrows(ResponseStatusException.class, () -> servicio.registrarSalida(apto, LocalDate.now().plusDays(1), null, null, false));
        servicio.registrarSalida(apto, hace(2), null, null, false);
        // No puede entrar alguien antes de la ultima salida
        assertThrows(ResponseStatusException.class, () -> servicio.asignar(apto, luis, hace(3), null, false));
        servicio.asignar(apto, luis, hace(2), null, false);
    }

    @Test
    void salidaSinInquilinoFalla() {
        assertThrows(ResponseStatusException.class, () -> servicio.registrarSalida(casa, LocalDate.now(), null, null, false));
    }
}
