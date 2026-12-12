package co.inmobiliaria360.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Properties;
import org.junit.jupiter.api.Test;

/**
 * application.properties se lee como ISO-8859-1: una tilde escrita en UTF-8 sale como "GÃ³mez" en el PDF.
 * Los caracteres no ASCII deben ir escapados (ó).
 */
class PropiedadesTest {

    @Test
    void applicationPropertiesSoloAscii() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/application.properties")) {
            byte[] bytes = in.readAllBytes();
            for (int i = 0; i < bytes.length; i++) {
                assertTrue(bytes[i] >= 0, "Carácter no ASCII en application.properties (byte " + i + "): usa \\uXXXX");
            }
        }
    }

    @Test
    void beneficiarioPorDefectoConTilde() throws Exception {
        Properties p = new Properties();
        try (InputStream in = getClass().getResourceAsStream("/application.properties")) {
            p.load(new InputStreamReader(in, StandardCharsets.ISO_8859_1));
        }
        assertEquals("${EMPRESA_BENEFICIARIO:Kelly Gómez}", p.getProperty("app.empresa.beneficiario"));
    }
}
