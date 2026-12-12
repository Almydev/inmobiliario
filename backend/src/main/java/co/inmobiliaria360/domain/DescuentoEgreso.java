package co.inmobiliaria360.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Entity @Table(name = "egreso_descuentos") @Getter @Setter
public class DescuentoEgreso {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @JsonIgnore @ManyToOne(optional = false, fetch = FetchType.LAZY) private ComprobanteEgreso comprobanteEgreso;
    @Enumerated(EnumType.STRING) private ConceptoDescuento concepto;
    private String descripcion;
    private BigDecimal valor;

    /** Texto para el PDF: "Servicios públicos - factura EPM de octubre". */
    public String texto() {
        return descripcion == null || descripcion.isBlank() ? concepto.etiqueta() : concepto.etiqueta() + " - " + descripcion;
    }
}
