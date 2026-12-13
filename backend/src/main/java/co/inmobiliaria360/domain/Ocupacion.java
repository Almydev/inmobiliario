package co.inmobiliaria360.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** Periodo en que un inquilino ocupa un inmueble. Abierta mientras no tenga fecha de salida. */
@Entity @Table(name = "ocupaciones") @Getter @Setter
public class Ocupacion {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) private Inmueble inmueble;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) private Inquilino inquilino;
    private LocalDate fechaIngreso;
    private LocalDate finContrato;
    private LocalDate fechaSalida;
    private String observacion;
    private Long creadoPor;
    private LocalDateTime creadoEn = LocalDateTime.now();

    public boolean abierta() {
        return fechaSalida == null;
    }
}
