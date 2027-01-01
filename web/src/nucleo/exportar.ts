// Convierte un informe en texto, CSV, Excel y Word. El PDF y la compresión los hace la parte nativa.
import { leerNumero } from './decimal'
import { mostrar } from './api'
import { aTitulo, type Valor } from './modelo'
import { anchoUtil, INTERLINEA, medidaPapel, TAMANO, type Desplegado, type Elemento, type Pagina, type Pieza, type Tramo, type Trazo } from './reporte'

export const FORMATOS = {
  pdf: { nombre: 'PDF', detalle: 'Igual que en la vista previa.' },
  xlsx: { nombre: 'Excel', detalle: 'Con números y fechas para seguir calculando.' },
  docx: { nombre: 'Word', detalle: 'Para editar el texto.' },
  csv: { nombre: 'CSV', detalle: 'Solo los registros, para otros programas.' },
  txt: { nombre: 'Texto', detalle: 'Sin formato.' },
} as const
export type FormatoArchivo = keyof typeof FORMATOS
/** Archivo de un paquete (Excel y Word): texto, o contenido en base64. */
export interface Parte {
  ruta: string
  texto?: string
  base64?: string
}

export interface ImagenLista {
  base64: string
  tipo: 'png' | 'jpeg'
}
/** Página en la que imágenes y gráficos ya son imágenes de una lista común: el logotipo se guarda una sola vez. */
export interface PaginaLista {
  ancho: number
  alto: number
  trazos: (Exclude<Trazo, { que: 'imagen' | 'grafico' }> | { que: 'imagen'; x: number; y: number; ancho: number; alto: number; indice: number })[]
}
/** `convertir` recibe una imagen o un gráfico y devuelve un PNG o un JPEG como «data:». */
export async function alistar(paginas: Pagina[], convertir: (t: Extract<Trazo, { que: 'imagen' | 'grafico' }>) => Promise<string | null>) {
  const imagenes: ImagenLista[] = []
  const vistas = new Map<string, number>()
  const listas: PaginaLista[] = []
  for (const p of paginas) {
    const trazos: PaginaLista['trazos'] = []
    for (const t of p.trazos) {
      if (t.que === 'texto' || t.que === 'recuadro') {
        trazos.push(t)
        continue
      }
      const clave = t.que === 'imagen' ? t.imagen : ''
      let indice = clave ? vistas.get(clave) : undefined
      if (indice === undefined) {
        const m = /^data:image\/(png|jpeg);base64,(.+)$/s.exec((await convertir(t)) ?? '')
        if (!m) continue
        indice = imagenes.push({ tipo: m[1] as ImagenLista['tipo'], base64: m[2] }) - 1
        if (clave) vistas.set(clave, indice)
      }
      trazos.push({ que: 'imagen', x: t.x, y: t.y, ancho: t.ancho, alto: t.alto, indice })
    }
    listas.push({ ancho: p.ancho, alto: p.alto, trazos })
  }
  return { paginas: listas, imagenes }
}

const DE_DATOS: Elemento['tipo'][] = ['campo', 'total', 'formula']

// ---- Texto ----

/** Coloca cada texto en su columna, como en una impresora de letra fija. */
export function aTexto(paginas: Pagina[]): string {
  const LETRA = 6.6
  return paginas
    .map((p) => {
      const filas: { y: number; textos: Extract<Pagina['trazos'][0], { que: 'texto' }>[] }[] = []
      for (const t of p.trazos.filter((t) => t.que === 'texto').sort((a, b) => a.y - b.y)) {
        const f = filas.at(-1)
        if (f && t.y - f.y < 6) f.textos.push(t)
        else filas.push({ y: t.y, textos: [t] })
      }
      const izquierda = Math.min(...filas.flatMap((f) => f.textos.map((t) => t.x)))
      const lineas: string[] = []
      let antes = filas[0]?.y ?? 0
      for (const f of filas) {
        // Un hueco grande se nota como una línea en blanco.
        if (f.y - antes > 34) lineas.push('')
        antes = f.y
        let l = ''
        for (const t of f.textos.sort((a, b) => a.x - b.x)) {
          const inicio = Math.round((t.x - izquierda) / LETRA)
          const ancho = Math.floor(t.ancho / LETRA)
          const sobra = Math.max(0, ancho - t.texto.length)
          const col = inicio + (t.alineacion === 'derecha' ? sobra : t.alineacion === 'centro' ? Math.floor(sobra / 2) : 0)
          l = l.padEnd(l ? Math.max(col, l.length + 1) : col) + t.texto
        }
        lineas.push(l.trimEnd())
      }
      return lineas.join('\r\n')
    })
    .join('\r\n\f')
}

// ---- Columnas: CSV y Excel ----

/** Título de un dato del detalle: el texto que tiene encima en un encabezado o, si no hay, el nombre del campo. */
function tituloDe(d: Desplegado, e: Elemento): string {
  const encima = [...d.informe.secciones]
    .filter((s) => s.visible && (s.tipo === 'encabezado' || s.tipo === 'grupo'))
    .flatMap((s) => s.elementos.filter((q) => q.tipo === 'texto' && q.texto && !q.texto.includes('{')))
    .find((q) => q.x < e.x + e.ancho && e.x < q.x + q.ancho)
  return encima?.texto ?? (e.campo ? aTitulo(e.relacion ? e.relacion.mostrar : e.campo) : e.tipo === 'texto' ? 'Texto' : 'Cálculo')
}
const delDetalle = (d: Desplegado) =>
  (d.informe.secciones.find((s) => s.tipo === 'detalle' && s.visible)?.elementos ?? [])
    .filter((e) => DE_DATOS.includes(e.tipo) || (e.tipo === 'texto' && e.texto?.includes('{')))
    .sort((a, b) => a.x - b.x || a.y - b.y)

function llano(p: Pieza | undefined): string {
  if (!p || p.valor === null) return ''
  return typeof p.valor === 'boolean' ? mostrar(p.valor, 'booleano') : String(p.valor)
}

/** Un registro por línea, con los grupos como columnas. Punto y coma: Excel en español lo abre en columnas. */
export function aCsv(d: Desplegado, separador = ';'): string {
  const campos = delDetalle(d)
  const decimal = new Intl.NumberFormat().format(1.5)[1]
  const celda = (s: string) => {
    // Excel ejecutaría como fórmula un texto que empiece así.
    const t = /^[=+@\t\r]|^-(?![\d.,]+$)/.test(s) ? `'${s}` : s
    return /["\r\n]/.test(t) || t.includes(separador) ? `"${t.replaceAll('"', '""')}"` : t
  }
  const lineas = [campos.map((e) => celda(tituloDe(d, e))).join(separador)]
  for (const t of d.tramos.filter((t) => t.registro !== undefined))
    lineas.push(
      campos
        .map((e) => {
          const p = t.piezas.find((q) => q.de.id === e.id)
          const s = llano(p)
          return celda(p && (p.clase === 'decimal' || p.clase === 'entero') && separador === ';' && decimal === ',' ? s.replace('.', ',') : s)
        })
        .join(separador),
    )
  // La marca inicial hace que Excel reconozca los acentos.
  return `\ufeff${lineas.join('\r\n')}\r\n`
}

const xml = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const CABECERA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const OFFICE = 'http://schemas.openxmlformats.org'
const columnaExcel = (n: number): string => (n < 26 ? '' : columnaExcel(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26))
const rgb = (c: string) => `FF${c.slice(1).toUpperCase()}`

/** Días desde 1900, como cuenta Excel. */
function serie(s: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?/.exec(s)
  if (!m || Number(m[1]) < 1901) return null
  const [a, me, d, h = 0, mi = 0, se = 0] = m.slice(1).map((n) => Number(n ?? 0))
  return Date.UTC(a, me - 1, d, h, mi, se) / 86_400_000 + 25_569
}

function formatoExcel(e: Elemento, p: Pieza): string {
  const dec = (n: number) => (n ? `.${'0'.repeat(n)}` : '')
  switch (e.formato) {
    case 'entero': return '#,##0'
    case 'numero': return `#,##0${dec(e.decimales ?? 2)}`
    case 'moneda': return `"${(e.simbolo ?? '$').replaceAll('"', '')}" #,##0${dec(e.decimales ?? 2)}`
    case 'porcentaje': return `#,##0${dec(e.decimales ?? 2)}" %"`
    case 'hora': return 'hh:mm'
    case 'fecha_larga': return 'd" de "mmmm" de "yyyy'
  }
  if (p.clase === 'fecha' || e.formato === 'fecha') return 'dd/mm/yyyy'
  if (p.clase === 'fecha_hora') return 'dd/mm/yyyy hh:mm'
  if (p.clase === 'decimal') return e.decimales === undefined ? '#,##0.######' : `#,##0${dec(e.decimales)}`
  return 'General'
}

/** Hoja con las secciones una debajo de otra. Las columnas salen de la posición de los elementos. */
export function aExcel(d: Desplegado): Parte[] {
  // Dos elementos comparten columna si empiezan casi a la misma altura horizontal.
  const usados = [...d.tramos.map((t) => t.seccion), ...(d.encabezado ? [d.encabezado] : [])].flatMap((s) => s.elementos).filter((e) => e.tipo === 'texto' || DE_DATOS.includes(e.tipo))
  const inicios: number[] = []
  for (const x of [...new Set(usados.map((e) => e.x))].sort((a, b) => a - b)) if (!inicios.length || x - inicios.at(-1)! > 12) inicios.push(x)
  const columna = (e: Elemento) => Math.max(0, inicios.findLastIndex((x) => x <= e.x + 0.5))

  const estilos = new Map<string, number>()
  const letras: string[] = ['<font><sz val="11"/><name val="Calibri"/></font>']
  const rellenos: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
  const formatos: string[] = []
  const xfs: string[] = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']
  const indice = (l: string[], s: string) => (l.includes(s) ? l.indexOf(s) : l.push(s) - 1)
  const estilo = (p: Pieza, fondo?: string): number => {
    const e = p.de
    const codigo = p.clase === 'texto' || e.tipo === 'texto' ? 'General' : formatoExcel(e, p)
    const relleno = p.fondo ?? fondo
    const clave = JSON.stringify([codigo, p.negrita, e.cursiva, e.subrayado, p.color, relleno, e.tamano, e.alineacion])
    if (!estilos.has(clave)) {
      const letra = indice(letras, `<font>${p.negrita ? '<b/>' : ''}${e.cursiva ? '<i/>' : ''}${e.subrayado ? '<u/>' : ''}<sz val="${Math.round((e.tamano ?? TAMANO) * 0.92)}"/>${p.color ? `<color rgb="${rgb(p.color)}"/>` : ''}<name val="Calibri"/></font>`)
      const fill = relleno ? indice(rellenos, `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(relleno)}"/></patternFill></fill>`) : 0
      const num = codigo === 'General' ? 0 : 164 + indice(formatos, codigo)
      const lado = e.alineacion && { izquierda: 'left', centro: 'center', derecha: 'right' }[e.alineacion]
      estilos.set(clave, xfs.push(`<xf numFmtId="${num}" fontId="${letra}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"${lado || e.crece ? ` applyAlignment="1"><alignment${lado ? ` horizontal="${lado}"` : ''}${e.crece ? ' wrapText="1" vertical="top"' : ''}/></xf>` : '/>'}`) - 1)
    }
    return estilos.get(clave)!
  }

  const filas: string[] = []
  const poner = (piezas: Pieza[], fondo?: string) => {
    // Lo que está a la misma altura forma una fila.
    const lineas: Pieza[][] = []
    for (const p of piezas.filter((p) => p.de.tipo === 'texto' || DE_DATOS.includes(p.de.tipo)).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const l = lineas.at(-1)
      if (l && p.y - l[0].y < 10) l.push(p)
      else lineas.push([p])
    }
    for (const l of lineas) {
      const n = filas.length + 1
      const celdas = new Map<number, string>()
      for (const p of l) {
        let c = columna(p.de)
        while (celdas.has(c)) c++
        const ref = `${columnaExcel(c)}${n}`
        const s = estilo(p, fondo)
        const numero = p.de.tipo === 'texto' || p.valor === null || p.valor === '' ? null
          : p.clase === 'fecha' || p.clase === 'fecha_hora' ? serie(String(p.valor))
          : (p.clase === 'entero' || p.clase === 'decimal') && leerNumero(String(p.valor)) !== null ? String(p.valor) : null
        celdas.set(c, numero !== null ? `<c r="${ref}" s="${s}"><v>${numero}</v></c>`
          : p.texto ? `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(p.texto.slice(0, 32_767))}</t></is></c>` : `<c r="${ref}" s="${s}"/>`)
      }
      filas.push(`<row r="${n}">${[...celdas].sort((a, b) => a[0] - b[0]).map(([, x]) => x).join('')}</row>`)
    }
  }
  // El encabezado de página sale una vez, delante de los datos.
  let puesto = !d.encabezado
  for (const t of d.tramos) {
    if (!puesto && t.seccion.tipo !== 'titulo') {
      puesto = true
      poner(piezasFijas(d, t), d.encabezado!.fondo)
    }
    poner(t.piezas, t.registro !== undefined && t.registro % 2 && t.seccion.alterno ? t.seccion.alterno : t.seccion.fondo)
  }
  const util = anchoUtil(d.informe)
  const anchos = inicios.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(6, ((inicios[i + 1] ?? util) - x) / 7).toFixed(1)}" customWidth="1"/>`).join('')
  const hoja = d.informe.titulo.replace(/[\\/?*[\]:]/g, ' ').trim().replace(/^'+|'+$/g, '').slice(0, 31) || 'Informe'
  return [
    { ruta: '[Content_Types].xml', texto: `${CABECERA}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { ruta: '_rels/.rels', texto: relaciones([['rId1', 'officeDocument', 'xl/workbook.xml']]) },
    { ruta: 'xl/workbook.xml', texto: `${CABECERA}<workbook xmlns="${OFFICE}/spreadsheetml/2006/main" xmlns:r="${OFFICE}/officeDocument/2006/relationships"><sheets><sheet name="${xml(hoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { ruta: 'xl/_rels/workbook.xml.rels', texto: relaciones([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'styles', 'styles.xml']]) },
    { ruta: 'xl/styles.xml', texto: `${CABECERA}<styleSheet xmlns="${OFFICE}/spreadsheetml/2006/main">${formatos.length ? `<numFmts count="${formatos.length}">${formatos.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${letras.length}">${letras.join('')}</fonts><fills count="${rellenos.length}">${rellenos.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs></styleSheet>` },
    { ruta: 'xl/worksheets/sheet1.xml', texto: `${CABECERA}<worksheet xmlns="${OFFICE}/spreadsheetml/2006/main">${anchos ? `<cols>${anchos}</cols>` : ''}<sheetData>${filas.join('')}</sheetData><pageSetup orientation="${d.informe.horizontal ? 'landscape' : 'portrait'}"/></worksheet>` },
  ]
}
const relaciones = (l: [string, string, string][]) =>
  `${CABECERA}<Relationships xmlns="${OFFICE}/package/2006/relationships">${l.map(([id, tipo, a]) => `<Relationship Id="${id}" Type="${OFFICE}/officeDocument/2006/relationships/${tipo}" Target="${a}"/>`).join('')}</Relationships>`

/** Los textos del encabezado de página que no dependen de la página. */
function piezasFijas(d: Desplegado, t: Tramo): Pieza[] {
  return d.encabezado!.elementos
    .filter((e) => e.tipo === 'texto' && !/\{paginas?\}/.test(e.texto ?? ''))
    .map((e): Pieza => {
      const texto = (e.texto ?? '').replace(/\{([^{}]+)\}/g, (todo, n: string) => {
        if (n === 'fecha') return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d.fuente.ahora)
        if (n === 'hora') return d.fuente.ahora.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
        if (n === 'grupo') return t.contexto.grupo
        const v: Valor | undefined = d.fuente.parametros[n]
        return v === undefined ? todo : String(v ?? '')
      })
      return { de: e, x: e.x, y: e.y, ancho: e.ancho, alto: e.alto, texto, valor: texto, clase: 'texto', color: e.color, fondo: e.fondo, negrita: e.negrita }
    })
}

// ---- Word ----

/** Cada texto queda en su sitio dentro de la página, en un marco que se puede editar. */
export function aWord(d: Desplegado, paginas: PaginaLista[], imagenes: ImagenLista[]): Parte[] {
  const tw = (px: number) => Math.round(px * 15) // 1/20 de punto
  const emu = (px: number) => Math.round(px * 9525)
  const cuerpo: string[] = []
  let dibujo = 0
  const ancla = (x: number, y: number, ancho: number, alto: number, contenido: string, uri: string) =>
    `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${++dibujo}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(ancho)}" cy="${emu(alto)}"/><wp:wrapNone/><wp:docPr id="${dibujo}" name="Dibujo ${dibujo}"/><a:graphic xmlns:a="${OFFICE}/drawingml/2006/main"><a:graphicData uri="${uri}">${contenido}</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`
  const forma = (ancho: number, alto: number) => `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(ancho)}" cy="${emu(alto)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`

  paginas.forEach((p, i) => {
    const dibujos: string[] = []
    const textos: string[] = []
    for (const t of p.trazos) {
      if (t.que === 'recuadro') {
        const relleno = t.fondo ? `<a:solidFill><a:srgbClr val="${t.fondo.slice(1)}"/></a:solidFill>` : '<a:noFill/>'
        const borde = t.borde && t.grosor ? `<a:ln w="${emu(t.grosor)}"><a:solidFill><a:srgbClr val="${t.borde.slice(1)}"/></a:solidFill></a:ln>` : '<a:ln><a:noFill/></a:ln>'
        dibujos.push(ancla(t.x, t.y, t.ancho, t.alto, `<wps:wsp><wps:cNvSpPr/><wps:spPr>${forma(t.ancho, t.alto)}${relleno}${borde}</wps:spPr><wps:bodyPr/></wps:wsp>`, 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape'))
      } else if (t.que !== 'texto') {
        const n = t.indice + 1
        dibujos.push(ancla(t.x, t.y, t.ancho, t.alto, `<pic:pic xmlns:pic="${OFFICE}/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Imagen ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr>${forma(t.ancho, t.alto)}</pic:spPr></pic:pic>`, `${OFFICE}/drawingml/2006/picture`))
      } else {
        const paso = t.tamano * INTERLINEA
        const lado = { izquierda: 'left', centro: 'center', derecha: 'right' }[t.alineacion]
        textos.push(
          `<w:p><w:pPr><w:framePr w:w="${tw(t.ancho)}" w:h="${tw(paso)}" w:hRule="exact" w:wrap="around" w:vAnchor="page" w:hAnchor="page" w:x="${Math.max(1, tw(t.x))}" w:y="${Math.max(1, tw(t.y - t.tamano))}"/><w:spacing w:before="0" w:after="0" w:line="${tw(paso)}" w:lineRule="exact"/><w:jc w:val="${lado}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="IBM Plex Sans" w:hAnsi="IBM Plex Sans" w:cs="Arial"/>${t.negrita ? '<w:b/>' : ''}${t.cursiva ? '<w:i/>' : ''}<w:color w:val="${t.color.slice(1)}"/><w:sz w:val="${Math.round(t.tamano * 1.5)}"/>${t.subrayado ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${xml(t.texto)}</w:t></w:r></w:p>`,
        )
      }
    }
    // El salto va en el párrafo que lleva los dibujos: así los textos caen en la misma página.
    cuerpo.push(`<w:p><w:pPr>${i ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${dibujos.join('')}</w:p>`, ...textos)
  })
  const m = medidaPapel(d.informe)
  const g = d.informe.margenes
  const espacios = `xmlns:w="${OFFICE}/wordprocessingml/2006/main" xmlns:r="${OFFICE}/officeDocument/2006/relationships" xmlns:wp="${OFFICE}/drawingml/2006/wordprocessingDrawing" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"`
  return [
    { ruta: '[Content_Types].xml', texto: `${CABECERA}<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>` },
    { ruta: '_rels/.rels', texto: relaciones([['rId1', 'officeDocument', 'word/document.xml']]) },
    { ruta: 'word/_rels/document.xml.rels', texto: relaciones(imagenes.map((q, i) => [`img${i + 1}`, 'image', `media/imagen${i + 1}.${q.tipo}`])) },
    ...imagenes.map((q, i) => ({ ruta: `word/media/imagen${i + 1}.${q.tipo}`, base64: q.base64 })),
    { ruta: 'word/document.xml', texto: `${CABECERA}<w:document ${espacios}><w:body>${cuerpo.join('')}<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p><w:sectPr><w:pgSz w:w="${tw(m.ancho)}" w:h="${tw(m.alto)}"${d.informe.horizontal ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(g.arriba)}" w:right="${tw(g.derecha)}" w:bottom="${tw(g.abajo)}" w:left="${tw(g.izquierda)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>` },
  ]
}
