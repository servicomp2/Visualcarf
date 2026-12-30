// Imágenes que se guardan dentro del proyecto.
import { mensajeError } from '../nucleo/api'
import { notar } from '../nucleo/avisos.svelte'

function elegir(): Promise<File | null> {
  return new Promise((ok) => {
    const i = document.createElement('input')
    i.type = 'file'
    i.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
    i.onchange = () => ok(i.files?.[0] ?? null)
    i.oncancel = () => ok(null)
    i.click()
  })
}

async function abrir(f: File): Promise<HTMLImageElement> {
  const datos = await new Promise<string>((ok, mal) => {
    const l = new FileReader()
    l.onload = () => ok(String(l.result))
    l.onerror = () => mal(new Error('No se pudo leer la imagen.'))
    l.readAsDataURL(f)
  })
  const img = new Image()
  img.src = datos
  await img.decode().catch(() => {
    throw new Error('El archivo no es una imagen válida.')
  })
  return img
}

function pintar(img: HTMLImageElement, ancho: number, alto: number, tipo: string, dx = 0, dy = 0, w = ancho, h = alto): string {
  const l = document.createElement('canvas')
  l.width = ancho
  l.height = alto
  const g = l.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, dx, dy, w, h)
  return l.toDataURL(tipo, 0.86)
}

/** Un icono es siempre un PNG cuadrado de 256 px, lo que admiten Windows y Linux. */
export async function elegirIcono(): Promise<string | null> {
  return conAviso(async (f) => {
    const img = await abrir(f)
    const n = 256
    const e = Math.min(n / (img.naturalWidth || n), n / (img.naturalHeight || n))
    const [w, h] = [(img.naturalWidth || n) * e, (img.naturalHeight || n) * e]
    return pintar(img, n, n, 'image/png', (n - w) / 2, (n - h) / 2, w, h)
  })
}

/** Las imágenes grandes se reducen: van dentro del ejecutable. */
export async function elegirImagen(): Promise<string | null> {
  return conAviso(async (f) => {
    const img = await abrir(f)
    const mayor = Math.max(img.naturalWidth, img.naturalHeight)
    if ((mayor <= 1600 && f.size <= 400_000) || f.type === 'image/svg+xml' || f.type === 'image/gif') {
      if (f.size > 3_000_000) throw new Error('La imagen pesa demasiado. El máximo es 3 MB.')
      return img.src
    }
    const e = Math.min(1, 1600 / mayor)
    const [w, h] = [Math.round(img.naturalWidth * e), Math.round(img.naturalHeight * e)]
    // PNG conserva la transparencia; si pesa mucho, JPEG basta para una foto.
    const png = f.type === 'image/jpeg' ? '' : pintar(img, w, h, 'image/png')
    return png && png.length < 1_500_000 ? png : pintar(img, w, h, f.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp')
  })
}

async function conAviso(hacer: (f: File) => Promise<string>): Promise<string | null> {
  const f = await elegir()
  if (!f) return null
  try {
    return await hacer(f)
  } catch (e) {
    notar(mensajeError(e), 'error')
    return null
  }
}
