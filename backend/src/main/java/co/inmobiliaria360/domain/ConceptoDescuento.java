package co.inmobiliaria360.domain;

/** Conceptos por los que se le descuenta al propietario en el comprobante de egreso. */
public enum ConceptoDescuento {
    SERVICIOS_PUBLICOS("Servicios públicos"),
    ARREGLOS_INMUEBLE("Arreglos del inmueble"),
    ADMINISTRACION("Administración"),
    GASTOS_BANCARIOS("Gastos bancarios"),
    OTROS("Otros");

    private final String etiqueta;

    ConceptoDescuento(String etiqueta) {
        this.etiqueta = etiqueta;
    }

    public String etiqueta() {
        return etiqueta;
    }
}
