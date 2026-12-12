package co.inmobiliaria360.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity @Table(name = "comprobantes_egreso", uniqueConstraints = @UniqueConstraint(columnNames = {"inmueble_id", "periodo", "dias"})) @Getter @Setter
public class ComprobanteEgreso {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    private Long consecutivo;
    private LocalDate fecha;
    /** Formato yyyy-MM */
    private String periodo;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) private Propietario propietario;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) private Inmueble inmueble;
    private String concepto;
    private int dias = 30;
    private BigDecimal valorBruto;
    private BigDecimal valorAdministracion = BigDecimal.ZERO;
    /** Suma de los descuentos discriminados. */
    private BigDecimal otrosDescuentos = BigDecimal.ZERO;
    @OneToMany(mappedBy = "comprobanteEgreso", cascade = CascadeType.ALL, orphanRemoval = true) @OrderBy("id")
    private List<DescuentoEgreso> descuentos = new ArrayList<>();
    private BigDecimal totalPagado;
    private String imputacionContable;
    @Enumerated(EnumType.STRING) private EstadoDocumento estado = EstadoDocumento.BORRADOR;
    private LocalDateTime enviadoEn;
    @Enumerated(EnumType.STRING) private MedioPago medioPago;
    private LocalDate fechaPago;
    private Long creadoPor;
    private LocalDateTime creadoEn = LocalDateTime.now();
}
