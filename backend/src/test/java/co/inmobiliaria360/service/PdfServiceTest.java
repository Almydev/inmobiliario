package co.inmobiliaria360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

class PdfServiceTest {

    private final PdfService pdf = new PdfService(Fixtures.empresa());

    private String texto(byte[] bytes) throws Exception {
        PdfReader reader = new PdfReader(bytes);
        try {
            return new PdfTextExtractor(reader).getTextFromPage(1);
        } finally {
            reader.close();
        }
    }

    @Test
    void generaUnPdfValidoConLosDatosDeLaCuenta() throws Exception {
        byte[] bytes = pdf.cuentaCobro(Fixtures.cuentaCobro(7, "ESTEBAN RINCON OSORIO"));

        assertEquals("%PDF", new String(bytes, 0, 4, StandardCharsets.US_ASCII));
        String t = texto(bytes);
        assertTrue(t.contains("ESTEBAN RINCON OSORIO"), t);
        assertTrue(t.contains("Nro. 7"), t);
        assertTrue(t.contains("UN MILLON SETECIENTOS CINCUENTA MIL PESOS"), t);
        assertTrue(t.contains("1.750.000"), t);
        assertTrue(t.contains("Beneficiario Prueba"), t);
        assertTrue(t.contains("CUENTA DE COBRO"), t);
        assertTrue(!t.contains("REMISIÓN"), t);
        assertTrue(t.contains("Bancolombia - Cuenta de ahorros"), t);
        assertTrue(t.contains("# 00011122233"), t);
    }

    @Test
    void elNombreDelArchivoEsElInquilinoYElNumero() {
        var c = Fixtures.cuentaCobro(12, "Esteban Rincón Osorio");
        assertEquals("Esteban Rincón Osorio - Cuenta de cobro 12.pdf", CuentaCobroService.nombreArchivo(c));
        var raro = Fixtures.cuentaCobro(3, "  ACME S.A.S. / sede: \"norte\"?  ");
        assertEquals("ACME S.A.S. sede norte - Cuenta de cobro 3.pdf", CuentaCobroService.nombreArchivo(raro));
    }

    @Test
    void elReciboDeCajaTraeFormaYFechaDelPago() throws Exception {
        var r = new co.inmobiliaria360.domain.ReciboCaja();
        r.setConsecutivo(5L);
        r.setFecha(java.time.LocalDate.of(2026, 12, 1));
        r.setCuentaCobro(Fixtures.cuentaCobro(9, "ANA PAGADORA"));
        r.setValor(new java.math.BigDecimal("1750000"));
        r.setMedio(co.inmobiliaria360.domain.MedioPago.EFECTIVO);
        String t = texto(pdf.reciboCaja(r));
        assertTrue(t.contains("RECIBO DE CAJA"), t);
        assertTrue(t.contains("ANA PAGADORA"), t);
        assertTrue(t.contains("Efectivo"), t);
        assertTrue(t.contains("01/12/2026"), t);
        assertTrue(t.contains("No. 9"), t);
    }

    @Test
    void textoConCaracteresEspecialesNoRompeElPdf() throws Exception {
        byte[] bytes = pdf.cuentaCobro(Fixtures.cuentaCobro(8, "MUÑOZ & CÍA <script>alert(1)</script> \"Ñandú\""));
        assertTrue(texto(bytes).contains("MUÑOZ"));
    }

    @Test
    void rendimiento_300PdfEnParaleloEnTiempoRazonable() throws Exception {
        int total = 300;
        var pool = Executors.newFixedThreadPool(8);
        long inicio = System.nanoTime();
        List<Future<Integer>> futuros = new ArrayList<>();
        for (int i = 1; i <= total; i++) {
            final int n = i;
            Callable<Integer> tarea = () -> pdf.cuentaCobro(Fixtures.cuentaCobro(n, "INQUILINO " + n)).length;
            futuros.add(pool.submit(tarea));
        }
        for (Future<Integer> f : futuros) assertTrue(f.get() > 1000);
        pool.shutdown();
        long ms = (System.nanoTime() - inicio) / 1_000_000;
        System.out.printf("PDF: %d documentos en %d ms (%.1f ms/doc)%n", total, ms, (double) ms / total);

        // Cota holgada para no fallar en maquinas lentas; el objetivo es detectar regresiones graves.
        assertTrue(ms < 30_000, "Generar " + total + " PDF tardó " + ms + " ms");
    }
}
