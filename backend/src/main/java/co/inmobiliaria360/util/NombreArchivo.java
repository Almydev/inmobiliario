package co.inmobiliaria360.util;

/**
 * Nombre legible para los PDF: "Esteban Rincón Osorio - Cuenta de cobro 12.pdf".
 * Quita los caracteres que Windows no admite en un nombre de archivo y conserva tildes y eñes.
 */
public final class NombreArchivo {
    private NombreArchivo() {}

    public static String pdf(String persona, String documento, Long consecutivo) {
        String nombre = persona == null ? "" : persona.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ")
                .replaceAll("\\s+", " ").trim();
        if (nombre.length() > 80) nombre = nombre.substring(0, 80).trim();
        // Windows no acepta nombres que terminan en punto
        nombre = nombre.replaceAll("[.]+$", "");
        String base = documento + " " + consecutivo;
        return (nombre.isEmpty() ? base : nombre + " - " + base) + ".pdf";
    }
}
