// Filas y columnas que van y vienen de una hoja de cálculo.

/** Lee lo que copian Excel y LibreOffice: tabuladores entre columnas y comillas si una celda ocupa varias líneas. */
export function deTabla(texto: string): string[][] {
  const filas: string[][] = [[]]
  let i = 0
  const s = texto.replace(/\r\n?/g, '\n')
  for (;;) {
    let celda = ''
    const cierre = s[i] === '"' ? finDeComillas(s, i) : -1
    if (cierre > 0) {
      celda = s.slice(i + 1, cierre).replaceAll('""', '"')
      i = cierre + 1
    } else while (i < s.length && s[i] !== '\t' && s[i] !== '\n') celda += s[i++]
    filas.at(-1)!.push(celda)
    if (i >= s.length) break
    if (s[i++] === '\n') {
      // La última línea acaba en salto: no es otra fila.
      if (i >= s.length) break
      filas.push([])
    }
  }
  return filas
}
/** Solo son comillas de celda si detrás viene otra celda: «"Sol" S.A.» es un texto normal. */
function finDeComillas(s: string, desde: number): number {
  for (let i = desde + 1; i < s.length; i++) {
    if (s[i] !== '"') continue
    if (s[i + 1] === '"') i++
    else return i + 1 === s.length || s[i + 1] === '\t' || s[i + 1] === '\n' ? i : -1
  }
  return -1
}

export const aTabla = (filas: string[][]) =>
  filas.map((f) => f.map((c) => (/[\t\n\r]|^"/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join('\t')).join('\n')

/** Copia desde un botón o un atajo. `execCommand` no pide permiso en ningún sistema. */
export async function copiarTexto(texto: string) {
  const previo = document.activeElement as HTMLElement | null
  const t = document.createElement('textarea')
  t.value = texto
  t.style.cssText = 'position:fixed;top:0;opacity:0'
  document.body.append(t)
  t.select()
  const bien = document.execCommand('copy')
  t.remove()
  previo?.focus({ preventScroll: true })
  if (!bien) await navigator.clipboard.writeText(texto)
}
