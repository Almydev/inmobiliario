package co.inmobiliaria360.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** Ingreso recibido del inquilino por una cuenta de cobro. La fecha es la del pago real, no la del registro. */
@Entity @Table(name = "recibos_caja") @Getter @Setter
public class ReciboCaja {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    private Long consecutivo;
    private LocalDate fecha;
    @OneToOne(optional = false, fetch = FetchType.LAZY) private CuentaCobro cuentaCobro;
    private BigDecimal valor;
    @Enumerated(EnumType.STRING) private MedioPago medio;
    private String observaciones;
    private Long creadoPor;
    private LocalDateTime creadoEn = LocalDateTime.now();
}
