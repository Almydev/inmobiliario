package co.inmobiliaria360.domain;

/** Por donde entra o sale el dinero: banco (consignacion o transferencia) o caja (efectivo). */
public enum MedioPago {
    BANCO("Banco"), EFECTIVO("Efectivo");

    private final String etiqueta;

    MedioPago(String etiqueta) {
        this.etiqueta = etiqueta;
    }

    public String etiqueta() {
        return etiqueta;
    }
}
