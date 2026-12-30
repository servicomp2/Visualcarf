// Formato del proyecto. Lo comparten el IDE y el motor de aplicaciones.

export type Tipo = 'texto' | 'texto_largo' | 'entero' | 'decimal' | 'booleano' | 'fecha' | 'fecha_hora' | 'otro'
export type Valor = string | number | boolean | null
export type Fila = Record<string, Valor>

export interface Columna {
  nombre: string
  tipo: Tipo
  nativo?: string
  obligatoria: boolean
  clave: boolean
  automatica: boolean
  referencia: string | null
}

export interface Tabla {
  nombre: string
  columnas: Columna[]
}

export type Conexion =
  | { motor: 'sqlite'; archivo: string }
  | {
      motor: 'postgres'
      servidor: string
      puerto: number
      base: string
      usuario: string
      /** Solo en memoria: nunca se guarda en el proyecto. */
      contrasena?: string
      cifrado: boolean
    }

export type TipoControl =
  | 'etiqueta' | 'texto' | 'texto_largo' | 'numero' | 'casilla' | 'fecha' | 'fecha_hora'
  | 'lista' | 'boton' | 'rejilla' | 'grafico' | 'panel'

export type Accion =
  | { tipo: 'guardar' }
  | { tipo: 'nuevo' }
  | { tipo: 'eliminar' }
  | { tipo: 'cerrar' }
  | { tipo: 'refrescar' }
  | { tipo: 'abrir'; formulario: string }
  | { tipo: 'mensaje'; texto: string }

export interface Relacion {
  tabla: string
  /** Campo que se enseña al usuario en lugar de la clave. */
  mostrar: string
}

export interface ColumnaRejilla {
  campo: string
  titulo: string
  relacion?: Relacion
}

export type FormaGrafico = 'barras' | 'horizontales' | 'lineas' | 'area' | 'circular' | 'anillo'

export interface Grafico {
  forma: FormaGrafico
  /** Campo que forma cada barra, punto o porción. */
  grupo: string
  /** Agrupación de las fechas. */
  periodo: 'dia' | 'mes' | 'anio' | null
  calculo: 'contar' | 'sumar' | 'promedio' | 'minimo' | 'maximo'
  campo: string | null
  porValor: boolean
  limite: number
  relacion?: Relacion
  /** Vuelve a leer los datos cada tantos segundos. 0: solo cuando cambian en la aplicación. */
  cadaSegundos: number
}

export interface Anclas {
  izquierda: boolean
  derecha: boolean
  arriba: boolean
  abajo: boolean
}

export interface Control {
  id: string
  tipo: TipoControl
  nombre: string
  x: number
  y: number
  ancho: number
  alto: number
  anclas: Anclas
  visible: boolean
  activo: boolean
  /** Etiqueta, botón, casilla y panel. */
  texto?: string
  /** Campo de la tabla del formulario. */
  campo?: string
  obligatorio?: boolean
  ayuda?: string
  estilo?: 'normal' | 'titulo' | 'secundario' | 'principal' | 'peligro'
  /** Lista: opciones fijas o tomadas de otra tabla. */
  opciones?: string[]
  relacion?: Relacion
  /** Rejilla. */
  tabla?: string
  columnas?: ColumnaRejilla[]
  buscador?: boolean
  /** Gráfico, sobre los datos de `tabla`. */
  grafico?: Grafico
  alAbrir?: string
  /** Acciones al pulsar. */
  clic?: Accion[]
}

export interface Formulario {
  id: string
  nombre: string
  titulo: string
  ancho: number
  alto: number
  enMenu: boolean
  tabla: string | null
  controles: Control[]
}

export interface Proyecto {
  formato: 1
  id: string
  nombre: string
  version: string
  tema: { acento: string; modo: 'claro' | 'oscuro' | 'sistema' }
  conexion: Conexion | null
  inicio: string | null
  formularios: Formulario[]
  /** Copia de las tablas, para crear la base local en cada equipo. */
  esquema?: Tabla[]
}

export function nuevoId(): string {
  const b = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
}

/** Convierte un nombre en uno apto para archivos: «Mi Tienda ñ» → «mi-tienda-n». */
export function aArchivo(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

/** «fecha_alta» → «Fecha alta». */
export function aTitulo(nombre: string): string {
  const s = nombre.replace(/_/g, ' ').replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2').trim().toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export interface FichaControl {
  nombre: string
  prefijo: string
  ancho: number
  alto: number
  /** Guarda un valor de la tabla. */
  dato: boolean
  inicial: Partial<Control>
}

export const CATALOGO: Record<TipoControl, FichaControl> = {
  etiqueta: { nombre: 'Etiqueta', prefijo: 'lbl', ancho: 160, alto: 24, dato: false, inicial: { texto: 'Etiqueta', estilo: 'normal' } },
  texto: { nombre: 'Caja de texto', prefijo: 'txt', ancho: 240, alto: 32, dato: true, inicial: {} },
  texto_largo: { nombre: 'Texto largo', prefijo: 'txt', ancho: 320, alto: 96, dato: true, inicial: {} },
  numero: { nombre: 'Número', prefijo: 'num', ancho: 160, alto: 32, dato: true, inicial: {} },
  casilla: { nombre: 'Casilla', prefijo: 'chk', ancho: 160, alto: 32, dato: true, inicial: { texto: 'Casilla' } },
  fecha: { nombre: 'Fecha', prefijo: 'fec', ancho: 160, alto: 32, dato: true, inicial: {} },
  fecha_hora: { nombre: 'Fecha y hora', prefijo: 'fec', ancho: 224, alto: 32, dato: true, inicial: {} },
  lista: { nombre: 'Lista', prefijo: 'lst', ancho: 240, alto: 32, dato: true, inicial: { opciones: [] } },
  boton: { nombre: 'Botón', prefijo: 'btn', ancho: 120, alto: 32, dato: false, inicial: { texto: 'Botón', estilo: 'normal', clic: [] } },
  rejilla: { nombre: 'Tabla de datos', prefijo: 'tbl', ancho: 560, alto: 280, dato: false, inicial: { columnas: [], buscador: true } },
  grafico: {
    nombre: 'Gráfico', prefijo: 'gra', ancho: 400, alto: 280, dato: false,
    inicial: {
      texto: '',
      grafico: { forma: 'barras', grupo: '', periodo: null, calculo: 'contar', campo: null, porValor: false, limite: 12, cadaSegundos: 0 },
    },
  },
  panel: { nombre: 'Panel', prefijo: 'pnl', ancho: 320, alto: 200, dato: false, inicial: { texto: '' } },
}

export function nombreLibre(form: Formulario, base: string): string {
  const usados = new Set(form.controles.map((c) => c.nombre.toLowerCase()))
  if (!usados.has(base.toLowerCase())) return base
  let n = 2
  while (usados.has(`${base}${n}`.toLowerCase())) n++
  return `${base}${n}`
}

export function crearControl(form: Formulario, tipo: TipoControl, x: number, y: number, extra: Partial<Control> = {}): Control {
  const f = CATALOGO[tipo]
  return {
    id: nuevoId(),
    tipo,
    nombre: nombreLibre(form, `${f.prefijo}${f.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' ')[0]}`),
    x,
    y,
    ancho: f.ancho,
    alto: f.alto,
    anclas: { izquierda: true, derecha: false, arriba: true, abajo: false },
    visible: true,
    activo: true,
    ...structuredClone(f.inicial),
    ...extra,
  }
}

export function crearFormulario(nombre: string, titulo: string): Formulario {
  return { id: nuevoId(), nombre, titulo, ancho: 800, alto: 560, enMenu: true, tabla: null, controles: [] }
}
