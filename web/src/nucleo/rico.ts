// Limpieza del texto con formato: solo se guarda y se enseña lo que está en esta lista.
const ETIQUETAS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'BR', 'P', 'DIV', 'SPAN', 'FONT', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'A'])
/** De estas no interesa ni el contenido. */
const FUERA = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TITLE', 'HEAD', 'SVG', 'MATH', 'TEXTAREA', 'SELECT'])
const ESTILOS = ['color', 'background-color', 'text-align', 'font-weight', 'font-style', 'text-decoration', 'font-size']

export function sanear(html: string): string {
  // Un documento aparte no carga imágenes ni ejecuta nada mientras se revisa.
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const salida = doc.createElement('div')
  const copiar = (de: Node, a: Node) => {
    for (const n of de.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) a.appendChild(doc.createTextNode(n.nodeValue ?? ''))
      if (!(n instanceof Element)) continue
      const nombre = n.nodeName.toUpperCase()
      if (FUERA.has(nombre)) continue
      if (!ETIQUETAS.has(nombre)) {
        copiar(n, a)
        continue
      }
      const e = doc.createElement(nombre)
      const estilo = (n as HTMLElement).style
      for (const k of ESTILOS) {
        const v = estilo?.getPropertyValue(k)
        if (v && !/url|expression|[\\<>]/i.test(v)) e.style.setProperty(k, v)
      }
      const color = n.getAttribute('color')
      if (nombre === 'FONT' && color && /^#?[\w]+$/.test(color)) e.setAttribute('color', color)
      const enlace = n.getAttribute('href')
      if (nombre === 'A' && enlace && /^(https?:|mailto:)/i.test(enlace)) e.setAttribute('href', enlace)
      a.appendChild(e)
      copiar(n, e)
    }
  }
  copiar(doc.body, salida)
  return salida.textContent?.trim() ? salida.innerHTML : ''
}
