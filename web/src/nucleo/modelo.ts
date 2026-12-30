// Formato del proyecto. Lo comparten el IDE y el motor de aplicaciones.

import type { FormatoArchivo } from './exportar'
import medidas from './medidas.json'
import type { Informe } from './reporte'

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
  | Servidor

export interface Servidor {
  motor: 'postgres' | 'mariadb'
  servidor: string
  puerto: number
  base: string
  usuario: string
  /** Solo en memoria: nunca se guarda en el proyecto. */
  contrasena?: string
  cifrado: boolean
}

export const MOTORES = {
  sqlite: { nombre: 'SQLite', puerto: 0, detalle: 'En un archivo local. No hay que instalar nada.' },
  postgres: { nombre: 'PostgreSQL', puerto: 5432, detalle: 'En un servidor, para varios equipos a la vez.' },
  mariadb: { nombre: 'MariaDB', puerto: 3306, detalle: 'En un servidor. Versión 10.5 o posterior.' },
} as const

export type TipoControl =
  | 'etiqueta' | 'texto' | 'texto_largo' | 'numero' | 'casilla' | 'interruptor' | 'opciones' | 'fecha' | 'hora' | 'fecha_hora'
  | 'calendario' | 'lista' | 'lista_visible' | 'deslizador' | 'progreso' | 'color' | 'boton' | 'enlace' | 'imagen' | 'separador'
  | 'figura' | 'rejilla' | 'grafico' | 'navegador' | 'panel' | 'grupo' | 'pestanas'
  // Sin aspecto propio dentro del formulario:
  | 'temporizador' | 'menu' | 'menu_contextual' | 'barra_herramientas' | 'barra_estado'

export type Accion =
  | { tipo: 'guardar'; callado?: boolean }
  | { tipo: 'nuevo' }
  | { tipo: 'eliminar'; callado?: boolean }
  | { tipo: 'cerrar' }
  | { tipo: 'salir' }
  | { tipo: 'primero' }
  | { tipo: 'anterior' }
  | { tipo: 'siguiente' }
  | { tipo: 'ultimo' }
  | { tipo: 'mostrar'; control: string }
  | { tipo: 'ocultar'; control: string }
  | { tipo: 'activar'; control: string }
  | { tipo: 'desactivar'; control: string }
  | { tipo: 'poner'; control: Dato; valor: string }
  | { tipo: 'sumar'; control: Dato; valor: string }
  | { tipo: 'refrescar' }
  | { tipo: 'abrir'; formulario: string }
  /** Las condiciones se suman a las del informe; `control` es un campo de su tabla. */
  | { tipo: 'informe'; informe: string; modo: ModoInforme; filtro: Condiciones }
  | { tipo: 'validar' }
  | { tipo: 'enfocar'; control: string }
  | { tipo: 'marcar_error'; control: string; texto: string }
  | { tipo: 'calcular'; control: Dato; a: string; operacion: Operacion; b: string }
  // Mensajes y ventanas que esperan una respuesta
  | { tipo: 'mensaje'; texto: string; titulo?: string; clase?: Clase }
  | { tipo: 'notificar'; texto: string; clase: Clase }
  | { tipo: 'notificar_sistema'; titulo: string; texto: string }
  | { tipo: 'preguntar'; texto: string; titulo?: string; clase?: Clase; si: string; no: string; entonces: Accion[]; sino: Accion[] }
  | { tipo: 'pedir'; texto: string; titulo?: string; entrada: Entrada; opciones: string[]; inicial: string; obligatorio: boolean; control: Dato; cancelar: Accion[] }
  // Condiciones, bucles y errores
  | { tipo: 'si'; condiciones: Condiciones; entonces: Accion[]; sino: Accion[] }
  | { tipo: 'repetir'; veces: string; acciones: Accion[] }
  | { tipo: 'mientras'; condiciones: Condiciones; acciones: Accion[] }
  /** En `filtro`, `control` es el nombre de un campo de la tabla. */
  | { tipo: 'por_cada'; tabla: string; filtro: Condiciones; acciones: Accion[] }
  | { tipo: 'intentar'; acciones: Accion[]; error: Accion[] }
  | { tipo: 'esperar'; ms: number }
  | { tipo: 'romper' }
  | { tipo: 'continuar' }
  | { tipo: 'detener' }

/** Verlo, imprimirlo o guardarlo directamente en un formato. */
export type ModoInforme = 'ver' | 'imprimir' | FormatoArchivo

/** Identificador de un control o, si empieza por «@», una variable del formulario. */
export type Dato = string
export type Clase = 'informacion' | 'exito' | 'aviso' | 'error'
export type Operacion = '+' | '-' | '*' | '/' | '%'
export type Entrada = 'texto' | 'parrafo' | 'numero' | 'fecha' | 'contrasena' | 'lista'
export type Operador =
  | 'vacio' | 'no_vacio' | 'valido' | 'no_valido' | 'marcado' | 'no_marcado'
  | 'igual' | 'distinto' | 'mayor' | 'mayor_igual' | 'menor' | 'menor_igual' | 'contiene' | 'no_contiene' | 'empieza' | 'termina'

export interface Condicion {
  control: Dato
  operador: Operador
  valor: string
}
export interface Condiciones {
  unir: 'todas' | 'alguna'
  lista: Condicion[]
}
/** Lo que debe cumplir el dato de un control y lo que se dice si no lo cumple. */
export interface Regla {
  operador: Operador
  valor: string
  texto: string
}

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

/** Qué admite una caja de texto. */
export type Formato = 'libre' | 'solo_texto' | 'solo_numeros' | 'alfanumerico' | 'correo' | 'telefono' | 'contrasena' | 'mascara'

/** Lo que no se indica queda como en el tema de la aplicación. */
export interface Aspecto {
  colorTexto?: string
  colorFondo?: string
  fuente?: string
  tamano?: number
  negrita?: boolean
  cursiva?: boolean
  subrayado?: boolean
  alineacion?: 'izquierda' | 'centro' | 'derecha'
  borde?: 'ninguno' | 'solido' | 'guiones' | 'puntos' | 'doble' | 'hundido' | 'relieve'
  colorBorde?: string
  anchoBorde?: number
  redondeo?: number
  sombra?: 'ninguna' | 'suave' | 'fuerte'
  opacidad?: number
  relleno?: number
}

/** Elemento de un menú, de un menú contextual o de una barra. */
export interface ElementoMenu {
  id: string
  /** Un guion solo («-») es una línea de separación. */
  texto: string
  icono?: string
  /** Por ejemplo, «Ctrl+N» o «F5». */
  atajo?: string
  activo: boolean
  acciones: Accion[]
  hijos: ElementoMenu[]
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
  /** Mensajes propios para cuando está vacío o no tiene un valor admitido. */
  avisoVacio?: string
  avisoInvalido?: string
  reglas?: Regla[]
  ayuda?: string
  estilo?: 'normal' | 'titulo' | 'secundario' | 'principal' | 'peligro'
  aspecto?: Aspecto
  /** Puntero del ratón, con su nombre en CSS. */
  cursor?: string
  sugerencia?: string
  icono?: string
  soloLectura?: boolean
  /** Caja de texto. */
  formato?: Formato
  /** 0: cifra; L: letra; A: letra o cifra. Lo demás se escribe tal cual. */
  mascara?: string
  mayusculas?: 'mayusculas' | 'minusculas'
  largo?: number
  /** Número, deslizador y progreso. */
  minimo?: number
  maximo?: number
  paso?: number
  decimales?: number
  /** Valor al empezar un registro o al abrir el formulario. En las fechas, «hoy» es la del día. */
  inicial?: string
  /** Imagen, como «data:». */
  imagen?: string
  ajuste?: 'contener' | 'cubrir' | 'estirar'
  figura?: 'rectangulo' | 'elipse'
  vertical?: boolean
  /** Contenedor que lo lleva dentro y, si son pestañas, en cuál está. */
  dentro?: { id: string; pagina: number }
  paginas?: string[]
  /** Temporizador. */
  intervalo?: number
  elementos?: ElementoMenu[]
  /** Menú contextual que se abre con el botón derecho. */
  menu?: string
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
  /** Al pulsar o, en un temporizador, cada vez que se cumple el intervalo. */
  clic?: Accion[]
  dobleClic?: Accion[]
  cambio?: Accion[]
  entrar?: Accion[]
  salir?: Accion[]
  /** Al salir del control, según cómo haya quedado su dato. */
  siVacio?: Accion[]
  siInvalido?: Accion[]
  siValido?: Accion[]
}

export interface Ventana {
  borde: 'redimensionable' | 'fija' | 'sin_borde'
  minimizar: boolean
  maximizar: boolean
  estado: 'normal' | 'maximizada'
  siempreEncima: boolean
  /** Qué se lee en la barra de título. */
  rotulo: 'formulario' | 'aplicacion' | 'ambos'
  /** Sin él, el de la aplicación. */
  icono?: string
  anchoMinimo?: number
  altoMinimo?: number
  /** Cómo se abre desde otro formulario. */
  apertura: 'ventana' | 'dentro'
  /** Bloquea el formulario que lo abrió hasta cerrarlo. */
  modal: boolean
}

export const VENTANA: Ventana = {
  borde: 'redimensionable', minimizar: true, maximizar: true, estado: 'normal', siempreEncima: false, rotulo: 'formulario', apertura: 'ventana', modal: true,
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
  /** Los proyectos anteriores no lo llevan: véase `ventanaDe`. */
  ventana?: Ventana
  colorFondo?: string
  menu?: string
  alAbrirse?: Accion[]
  antesGuardar?: Accion[]
  alGuardar?: Accion[]
  /** Fallos que ninguna acción «Intentar» haya atendido. */
  alError?: Accion[]
}

export const ventanaDe = (f: Formulario): Ventana => ({ ...VENTANA, ...f.ventana })

export interface Proyecto {
  formato: 1
  id: string
  nombre: string
  version: string
  tema: { acento: string; modo: 'claro' | 'oscuro' | 'sistema' }
  conexion: Conexion | null
  inicio: string | null
  /** Icono de la aplicación, como «data:image/png». */
  icono?: string
  /** Lista lateral con los formularios del menú. */
  navegacion?: 'lateral' | 'ninguna'
  formularios: Formulario[]
  informes?: Informe[]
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
  contenedor?: boolean
  /** Va en la bandeja, bajo el formulario. */
  bandeja?: boolean
}

const MEDIDA = { ancho: 240, alto: 32 }
const nada = { ancho: 0, alto: 0, dato: false, bandeja: true }

export const CATALOGO: Record<TipoControl, FichaControl> = {
  etiqueta: { nombre: 'Etiqueta', prefijo: 'lbl', ancho: 160, alto: 24, dato: false, inicial: { texto: 'Etiqueta', estilo: 'normal' } },
  texto: { nombre: 'Caja de texto', prefijo: 'txt', ...MEDIDA, dato: true, inicial: { formato: 'libre' } },
  texto_largo: { nombre: 'Texto largo', prefijo: 'txt', ancho: 320, alto: 96, dato: true, inicial: {} },
  numero: { nombre: 'Número', prefijo: 'num', ancho: 160, alto: 32, dato: true, inicial: {} },
  casilla: { nombre: 'Casilla', prefijo: 'chk', ancho: 160, alto: 32, dato: true, inicial: { texto: 'Casilla' } },
  interruptor: { nombre: 'Interruptor', prefijo: 'int', ancho: 160, alto: 32, dato: true, inicial: { texto: 'Interruptor' } },
  opciones: { nombre: 'Botones de opción', prefijo: 'opt', ancho: 200, alto: 96, dato: true, inicial: { opciones: ['Opción 1', 'Opción 2', 'Opción 3'] } },
  fecha: { nombre: 'Fecha', prefijo: 'fec', ancho: 160, alto: 32, dato: true, inicial: {} },
  hora: { nombre: 'Hora', prefijo: 'hor', ancho: 120, alto: 32, dato: true, inicial: {} },
  fecha_hora: { nombre: 'Fecha y hora', prefijo: 'fec', ancho: 224, alto: 32, dato: true, inicial: {} },
  calendario: { nombre: 'Calendario', prefijo: 'cal', ancho: 280, alto: 272, dato: true, inicial: {} },
  lista: { nombre: 'Lista desplegable', prefijo: 'lst', ...MEDIDA, dato: true, inicial: { opciones: [] } },
  lista_visible: { nombre: 'Lista', prefijo: 'lst', ancho: 200, alto: 136, dato: true, inicial: { opciones: ['Elemento 1', 'Elemento 2'] } },
  deslizador: { nombre: 'Deslizador', prefijo: 'des', ...MEDIDA, dato: true, inicial: { minimo: 0, maximo: 100, paso: 1 } },
  progreso: { nombre: 'Barra de progreso', prefijo: 'pro', ancho: 240, alto: 16, dato: true, inicial: { minimo: 0, maximo: 100, inicial: '40' } },
  color: { nombre: 'Color', prefijo: 'col', ancho: 64, alto: 32, dato: true, inicial: { inicial: '#005961' } },
  boton: { nombre: 'Botón', prefijo: 'btn', ancho: 120, alto: 32, dato: false, inicial: { texto: 'Botón', estilo: 'normal', clic: [] } },
  enlace: { nombre: 'Enlace', prefijo: 'enl', ancho: 160, alto: 24, dato: false, inicial: { texto: 'Enlace', clic: [] } },
  imagen: { nombre: 'Imagen', prefijo: 'img', ancho: 160, alto: 120, dato: false, inicial: { ajuste: 'contener' } },
  separador: { nombre: 'Línea', prefijo: 'lin', ancho: 320, alto: 16, dato: false, inicial: { vertical: false } },
  figura: { nombre: 'Figura', prefijo: 'fig', ancho: 120, alto: 80, dato: false, inicial: { figura: 'rectangulo' } },
  rejilla: { nombre: 'Tabla de datos', prefijo: 'tbl', ancho: 560, alto: 280, dato: false, inicial: { columnas: [], buscador: true } },
  grafico: {
    nombre: 'Gráfico', prefijo: 'gra', ancho: 400, alto: 280, dato: false,
    inicial: {
      texto: '',
      grafico: { forma: 'barras', grupo: '', periodo: null, calculo: 'contar', campo: null, porValor: false, limite: 12, cadaSegundos: 0 },
    },
  },
  navegador: { nombre: 'Navegador de registros', prefijo: 'nav', ancho: 280, alto: 32, dato: false, inicial: {} },
  panel: { nombre: 'Panel', prefijo: 'pnl', ancho: 320, alto: 200, dato: false, contenedor: true, inicial: { texto: '' } },
  grupo: { nombre: 'Grupo', prefijo: 'grp', ancho: 320, alto: 200, dato: false, contenedor: true, inicial: { texto: 'Grupo' } },
  pestanas: { nombre: 'Pestañas', prefijo: 'tab', ancho: 480, alto: 280, dato: false, contenedor: true, inicial: { paginas: ['Pestaña 1', 'Pestaña 2'] } },
  temporizador: { nombre: 'Temporizador (Timer)', prefijo: 'tmr', ...nada, inicial: { intervalo: 1000, clic: [] } },
  menu: { nombre: 'Menú', prefijo: 'mnu', ...nada, inicial: { elementos: [] } },
  menu_contextual: { nombre: 'Menú contextual', prefijo: 'ctx', ...nada, inicial: { elementos: [] } },
  barra_herramientas: { nombre: 'Barra de herramientas', prefijo: 'bar', ...nada, inicial: { elementos: [] } },
  barra_estado: { nombre: 'Barra de estado', prefijo: 'est', ...nada, inicial: { texto: 'Listo' } },
}

/** Caja de herramientas: algunos controles aparecen ya preparados para un uso. */
export interface Pieza {
  id: string
  nombre: string
  icono: string
  tipo: TipoControl
  extra?: Partial<Control>
}
const pieza = (tipo: TipoControl): Pieza => ({ id: tipo, nombre: CATALOGO[tipo].nombre, icono: tipo, tipo })
const caja = (id: string, nombre: string, extra: Partial<Control>, icono = id): Pieza => ({ id, nombre, icono, tipo: 'texto', extra })

export const PIEZAS: { categoria: string; piezas: Pieza[] }[] = [
  { categoria: 'Comunes', piezas: (['boton', 'etiqueta', 'enlace', 'casilla', 'interruptor', 'opciones', 'lista', 'lista_visible', 'imagen'] as const).map(pieza) },
  {
    categoria: 'Cajas de texto',
    piezas: [
      pieza('texto'), pieza('texto_largo'),
      caja('solo_texto', 'Solo texto', { formato: 'solo_texto' }),
      caja('solo_numeros', 'Solo números', { formato: 'solo_numeros' }),
      caja('contrasena', 'Contraseña', { formato: 'contrasena' }),
      caja('mascara', 'Con máscara', { formato: 'mascara', mascara: '00-000-000' }),
      caja('correo', 'Correo', { formato: 'correo' }),
      caja('telefono', 'Teléfono', { formato: 'telefono' }),
    ],
  },
  { categoria: 'Números y fechas', piezas: (['numero', 'deslizador', 'progreso', 'fecha', 'hora', 'fecha_hora', 'calendario', 'color'] as const).map(pieza) },
  { categoria: 'Datos', piezas: (['rejilla', 'grafico', 'navegador'] as const).map(pieza) },
  { categoria: 'Contenedores', piezas: (['panel', 'grupo', 'pestanas'] as const).map(pieza) },
  { categoria: 'Menús y barras', piezas: (['menu', 'menu_contextual', 'barra_herramientas', 'barra_estado'] as const).map(pieza) },
  { categoria: 'Dibujo', piezas: (['separador', 'figura'] as const).map(pieza) },
  { categoria: 'Componentes', piezas: [pieza('temporizador')] },
]

/** Alto que ocupan los menús y barras alrededor del contenido. */
export const ALTO_BARRA = medidas
export const altoBarras = (f: Formulario) =>
  (['menu', 'barra_herramientas', 'barra_estado'] as const).reduce((s, t) => s + (f.controles.some((c) => c.tipo === t && c.visible) ? ALTO_BARRA[t] : 0), 0)

/** Un control y todo lo que lleva dentro. */
export function conContenido(f: Formulario, ids: string[]): Set<string> {
  const todos = new Set(ids)
  for (let antes = -1; antes !== todos.size; ) {
    antes = todos.size
    for (const c of f.controles) if (c.dentro && todos.has(c.dentro.id)) todos.add(c.id)
  }
  return todos
}

/** Se ve si no está en una pestaña cerrada ni en un contenedor oculto. */
export function seVe(f: Formulario, c: Control, pagina: (id: string) => number, visible: (c: Control) => boolean): boolean {
  for (let k: Control | undefined = c, n = 0; k && n < 50; n++) {
    if (!visible(k)) return false
    const d: Control['dentro'] = k.dentro
    if (!d) return true
    k = f.controles.find((o) => o.id === d.id)
    if (k?.tipo === 'pestanas' && d.pagina !== pagina(k.id)) return false
  }
  return true
}

/** Añade el control en su sitio de la lista: los contenedores van detrás de lo que llevan. */
export function colocar(f: Formulario, c: Control) {
  if (!CATALOGO[c.tipo].contenedor) return void f.controles.push(c)
  const padre = f.controles.findIndex((o) => o.id === c.dentro?.id)
  f.controles.splice(padre + 1, 0, c)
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
  return { id: nuevoId(), nombre, titulo, ancho: 800, alto: 560, enMenu: true, tabla: null, controles: [], ventana: { ...VENTANA } }
}
