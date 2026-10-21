/* Genera la cotizacion en PDF a partir de cotizacion.json + plantilla.css + tipografia.css.
 * Uso: node generar.cjs [datos.json]   -> salida/Cotizacion_<Cliente>_<fecha>.pdf
 * Requiere Chrome o Edge instalado (modo headless, sin dependencias npm).
 */
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const datos = JSON.parse(fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, 'cotizacion.json')), 'utf8'))
const SALIDA = path.join(__dirname, 'salida')
fs.mkdirSync(SALIDA, { recursive: true })

const cop = (n) => '$ ' + n.toLocaleString('es-CO')
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const [a, m, d] = datos.fecha.split('-').map(Number)
const fechaLarga = `${String(d).padStart(2, '0')} de ${MESES[m - 1]} de ${a}`
const total = datos.modulos.reduce((s, x) => s + x.valor, 0)
const totalLista = datos.modulos.reduce((s, x) => s + x.valorLista, 0)
const pct = (1 - datos.modulos[0].valor / datos.modulos[0].valorLista) * 100
const pctTxt = (Math.round(pct * 100) / 100).toLocaleString('es-CO') + ' %'
const pctCorto = Math.round(pct) + ' %'
const ahorro = totalLista - total
const costos = datos.costos
const totalMensual = costos.reduce((s, x) => s + (x.mensual || 0), 0)
const totalUnico = costos.filter((x) => x.periodicidad === 'Pago único').reduce((s, x) => s + x.valor, 0)
const valorOGratis = (n) => (n === 0 ? 'Gratis' : cop(n))
const filasCostos = costos
  .map((x) => `<tr class="fila"><td><div class="m">${x.nombre}</div><div class="d">${x.detalle}</div></td><td class="per">${x.periodicidad}</td><td class="der v">${valorOGratis(x.valor)}</td><td class="der v">${x.mensual == null ? '—' : valorOGratis(x.mensual)}</td></tr>`)
  .join('')
const c = datos.cliente.nombre
const p = datos.proveedor

const filas = datos.modulos
  .map((x, i) => `<tr class="fila"><td class="n">${i + 1}</td><td><div class="m">${x.nombre}</div><div class="d">${x.detalle}</div></td><td class="der v lista">${cop(x.valorLista)}</td><td class="der v">${cop(x.valor)}<span class="desc">−${pctCorto}</span></td></tr>`)
  .join('')
const lista = (xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`
const marca = '<img class="marca-agua" src="../img/logo-almydev.png" alt="">'

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cotización ${datos.numero}</title>
<link rel="stylesheet" href="../plantilla.css"></head><body>
<section class="pagina">${marca}
  <img class="logo" src="../img/logo-almydev.png" alt="Almydev">
  <div class="cabecera"><h1>COTIZACIÓN N.º ${datos.numero}</h1><p>Fecha: ${fechaLarga}</p><p>Vigencia: ${datos.vigenciaDias} días</p></div>
  <div class="partes">
    <div class="caja"><div class="et">Cliente</div><div class="nom">${c}</div><div>${datos.cliente.detalle}</div></div>
    <div class="caja"><div class="et">Proveedor</div><div class="nom">${p.nombre}</div>${p.lineas.map((l) => `<div>${l}</div>`).join('')}<div>Web: <a href="https://${p.web}">${p.web}</a></div></div>
  </div>
  <h2>1. Objeto de la cotización</h2><p>${datos.objeto}</p>
  <h2>2. Módulos propuestos</h2>
  <table><thead><tr><th>#</th><th>Módulo</th><th class="der">Valor lista</th><th class="der">Con descuento</th></tr></thead><tbody>${filas}
  <tr class="total"><td colspan="2">${datos.totalEtiqueta}</td><td class="der lista">${cop(totalLista)}</td><td class="der">${cop(total)}</td></tr>
  <tr class="ahorro"><td colspan="4">Descuento aplicado: <b>${pctTxt}</b> · Ahorro total de <b>${cop(ahorro)}</b> frente al valor de lista</td></tr></tbody></table>
</section>
<section class="pagina">${marca}
  <div class="nota" style="margin-top:0">${datos.descuento}</div>
  <h2>3. ${datos.costosTitulo}</h2><p>${datos.costosIntro}</p>
  <table><thead><tr><th>Concepto</th><th>Periodicidad</th><th class="der">Valor promedio</th><th class="der">Mensual aprox.</th></tr></thead><tbody>${filasCostos}
  <tr class="total"><td colspan="2">Operación mensual estimada (sin despliegue)</td><td></td><td class="der">${cop(totalMensual)}</td></tr>
  <tr class="total"><td colspan="2">Despliegue e implementación (pago único)</td><td></td><td class="der">${cop(totalUnico)}</td></tr></tbody></table>
  <p class="pie">${datos.costosNota}</p>
  <h2>4. Administración y mantenimiento mensual</h2>
  <table><thead><tr><th>Servicio recurrente</th><th class="der">Valor mensual</th></tr></thead><tbody><tr><td>${datos.mensual.nombre}</td><td class="der v">${cop(datos.mensual.valor)}</td></tr></tbody></table>
  <p style="margin-top:3mm">Este servicio incluye: ${datos.mensual.incluye}</p>
</section>
<section class="pagina">${marca}
  <h2 style="margin-top:0">5. Metodología y entregas</h2>${lista(datos.metodologia)}
  <h2>6. Condiciones de pago</h2>${lista(datos.pagos)}
  <div class="nota"><b>Nota:</b> los valores no incluyen IVA y se mantienen vigentes durante ${datos.vigenciaDias} días a partir de la fecha de esta cotización. Las condiciones de pago se acuerdan al momento de la aprobación de la cotización.</div>
  <h2>7. Aceptación</h2><p>Al firmar la presente cotización, <b>${c}</b> acepta el alcance, los valores y las condiciones aquí descritas.</p>
  <div class="firmas"><div><div class="nom">${c}</div><div class="sub">Firma del cliente · Cargo</div></div><div><div class="nom">ALMYDEV</div><div class="sub">${p.nombre} · Desarrollador</div></div></div>
</section></body></html>`

const htmlPath = path.join(SALIDA, '_cotizacion.html')
fs.writeFileSync(htmlPath, html)

const slug = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '')
const pdf = path.join(SALIDA, `Cotizacion_${slug}_${datos.fecha}.pdf`)
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((x) => fs.existsSync(x))
if (!CHROME) throw new Error('No se encontro Chrome ni Edge')
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=5000', `--print-to-pdf=${pdf}`, 'file:///' + htmlPath.replace(/\\/g, '/')], { stdio: 'ignore' })
console.log('Generado:', pdf, '- total', cop(total))
