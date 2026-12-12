/**
 * WhatsApp sin integraciones de pago: en el celular se comparte el PDF directo (hoja de compartir del sistema);
 * en el computador se descarga el PDF con su nombre y se abre el chat del numero con el mensaje listo para adjuntarlo.
 */

/** Numero en formato internacional sin "+" (Colombia por defecto). null si no parece un celular valido. */
export function numeroWhatsApp(telefono) {
  const d = String(telefono ?? '').replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('3')) return `57${d}`
  if (d.length === 12 && d.startsWith('57')) return d
  if (d.length >= 11 && d.length <= 15) return d
  return null
}

export const esMovil = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

export const enlaceChat = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`

/** Intenta compartir el archivo con la hoja nativa (celular). Devuelve true si se compartio. */
export async function compartirArchivo(archivo, texto) {
  if (!navigator.canShare?.({ files: [archivo] })) return false
  try {
    await navigator.share({ files: [archivo], text: texto })
    return true
  } catch (err) {
    if (err?.name === 'AbortError') throw err // la persona cancelo
    return false
  }
}
