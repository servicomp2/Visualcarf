// Filas del panel de propiedades y de eventos. Cada una sabe leer y cambiar su dato, de modo
// que la misma sirve para un control o para varios elegidos a la vez.
import { EVENTOS_CONTROL, EVENTOS_FORMULARIO } from '../nucleo/acciones'
import { antepasados, completar, heredaDe } from '../nucleo/herencia'
import { campoVisible, columnasRejilla, relacionDe } from '../nucleo/generador'
import { encajar, redimensionar } from '../nucleo/geometria'
import {
  CATALOGO, ventanaDe,
  type Accion, type Aspecto, type Control, type Formulario, type Grafico, type Proyecto, type Regla, type Tabla, type TipoControl, type Ventana,
} from '../nucleo/modelo'

export interface Fila<T> {
  id: string
  cat: string
  nombre: string
  tipo: 'texto' | 'parrafo' | 'lineas' | 'numero' | 'si' | 'lista' | 'color' | 'imagen' | 'icono' | 'glifo' | 'anclas' | 'columnas' | 'menu' | 'nombre' | 'acciones' | 'reglas' | 'formula' | 'condiciones_tabla'
    /** Solo en los informes. */
    | 'citado' | 'condiciones' | 'resaltes' | 'filtro' | 'grupos' | 'orden' | 'parametros'
  parrafo?: boolean
  leer: (o: T) => any
  poner: (o: T, v: any) => void
  opciones?: [string, string][]
  min?: number
  max?: number
  /** Lo que se ve si no hay valor. */
  vacio?: string
  ayuda: string
}

const FUENTES: [string, string][] = [
  ['', 'La del tema'], ["'IBM Plex Sans', sans-serif", 'IBM Plex Sans'], ['Arial, Helvetica, sans-serif', 'Arial'], ['Verdana, sans-serif', 'Verdana'], ['Tahoma, sans-serif', 'Tahoma'],
  ["Georgia, 'Times New Roman', serif", 'Georgia'], ["'Times New Roman', Times, serif", 'Times New Roman'], ["'Courier New', monospace", 'Courier New'], ['monospace', 'Monoespaciada'],
]
export const CURSORES: [string, string][] = [
  ['', 'Predeterminado'], ['default', 'Flecha'], ['pointer', 'Mano'], ['text', 'Texto'], ['wait', 'Espera'], ['progress', 'En segundo plano'], ['help', 'Ayuda'], ['crosshair', 'Cruz'],
  ['move', 'Mover'], ['grab', 'Agarrar'], ['not-allowed', 'Prohibido'], ['ew-resize', 'Ancho'], ['ns-resize', 'Alto'], ['nwse-resize', 'Diagonal'], ['zoom-in', 'Ampliar'], ['none', 'Oculto'],
]
const BORDES: [string, string][] = [
  ['', 'El del tema'], ['ninguno', 'Ninguno'], ['solido', 'Línea'], ['guiones', 'Guiones'], ['puntos', 'Puntos'], ['doble', 'Doble'], ['hundido', 'Hundido'], ['relieve', 'En relieve'],
]
const FORMATOS: [string, string][] = [
  ['libre', 'Libre'], ['solo_texto', 'Solo texto'], ['solo_numeros', 'Solo números'], ['alfanumerico', 'Letras y números'], ['correo', 'Correo'], ['telefono', 'Teléfono'],
  ['contrasena', 'Contraseña'], ['mascara', 'Con máscara'],
]
const nada = (v: string) => v || undefined
const SIN_TEXTO: TipoControl[] = ['separador', 'figura', 'imagen', 'progreso', 'deslizador', 'color', 'navegador']

const entre = (n: number, min = -1e12, max = 1e12) => Math.min(max, Math.max(min, n))

export function filasControl(p: Proyecto, f: Formulario, c: Control, tablas: Tabla[]): Fila<Control>[] {
  const ficha = CATALOGO[c.tipo]
  const r: Fila<Control>[] = []
  const fila = (cat: string, id: string, nombre: string, tipo: Fila<Control>['tipo'], ayuda: string, extra: Partial<Fila<Control>> = {}) =>
    r.push({ cat, id, nombre, tipo, ayuda, leer: (o) => o[id as keyof Control], poner: (o, v) => ((o as any)[id] = v), ...extra })
  const numero = (cat: string, id: string, nombre: string, ayuda: string, min?: number, max?: number, vacio?: string) =>
    fila(cat, id, nombre, 'numero', ayuda, { min, max, vacio, poner: (o, v) => ((o as any)[id] = v === undefined ? undefined : entre(v, min, max)) })
  const aspecto = (id: keyof Aspecto, nombre: string, tipo: Fila<Control>['tipo'], ayuda: string, extra: Partial<Fila<Control>> = {}) =>
    fila('Apariencia', `aspecto.${id}`, nombre, tipo, ayuda, {
      leer: (o) => o.aspecto?.[id],
      poner: (o, v) => {
        const a = { ...o.aspecto, [id]: v === '' ? undefined : v }
        for (const k of Object.keys(a) as (keyof Aspecto)[]) if (a[k] === undefined) delete a[k]
        o.aspecto = Object.keys(a).length ? a : undefined
      },
      ...extra,
    })
  const es = (...t: TipoControl[]) => t.includes(c.tipo)
  const tabla = tablas.find((t) => t.nombre === f.tabla)
  const lista = (l: string[]): [string, string][] => l.map((n) => [n, n])

  fila('Diseño', 'nombre', 'Nombre', 'nombre', 'Identifica el control dentro del formulario.')

  if (c.texto !== undefined)
    fila('Contenido', 'texto', es('grafico', 'panel', 'grupo') ? 'Título' : 'Texto', es('etiqueta') ? 'parrafo' : 'texto', 'Lo que se lee en el control.')
  if (es('pestanas')) fila('Contenido', 'paginas', 'Pestañas', 'lineas', 'Una por línea. Pulsa una pestaña en el formulario para trabajar en ella.', { poner: (o, v: string[]) => (o.paginas = v.length ? v : ['Pestaña 1']) })
  if (es('boton')) fila('Contenido', 'icono', 'Icono', 'glifo', 'Dibujo junto al texto.')
  if (es('archivo')) {
    fila('Contenido', 'carpeta', 'Elegir carpeta', 'si', 'Se elige una carpeta en lugar de un archivo.')
    if (!c.carpeta) fila('Contenido', 'tipos', 'Tipos de archivo', 'lineas', 'Extensiones admitidas, una por línea: pdf, png… Sin ninguna, todos.', { leer: (o) => o.tipos ?? [], poner: (o, v: string[]) => (o.tipos = v.map((t) => t.replace(/^\*?\./, '').toLowerCase()).filter((t) => /^[a-z0-9]+$/.test(t))) })
  }
  if (es('web')) fila('Contenido', 'direccion', 'Dirección', 'formula', 'Página de internet. Puede llevar datos: https://…/{txtCodigo}. Algunas páginas no permiten verse dentro de otro programa.')
  if (es('vista_lista')) {
    fila('Contenido', 'modo', 'Aspecto', 'lista', 'Cómo se ve cada registro.', { opciones: [['iconos', 'Iconos'], ['tarjetas', 'Tarjetas'], ['lista', 'Lista']] })
    fila('Contenido', 'icono', 'Icono', 'glifo', 'Dibujo de los registros sin imagen.')
  }
  if (es('divisor')) {
    fila('Contenido', 'vertical', 'Lado a lado', 'si', 'Sin marcar, una parte queda encima de la otra.', { poner: (o, v) => encajar(f, o, { vertical: v } as object) })
    numero('Contenido', 'division', 'Primera parte', 'Medida en píxeles. También se mueve con el ratón.', 0, 5000)
    r.at(-1)!.poner = (o, v) => encajar(f, o, { division: Math.max(0, Math.round(v ?? 200)) })
  }
  if (es('imagen')) {
    fila('Contenido', 'imagen', 'Imagen', 'imagen', 'Se guarda dentro de la aplicación.')
    fila('Contenido', 'ajuste', 'Ajuste', 'lista', 'Cómo ocupa el espacio.', { opciones: [['contener', 'Entera'], ['cubrir', 'Llenar y recortar'], ['estirar', 'Estirar']] })
  }
  if (es('separador')) fila('Contenido', 'vertical', 'Vertical', 'si', 'Línea de arriba abajo.')
  if (es('figura')) fila('Contenido', 'figura', 'Forma', 'lista', 'Rectángulo o elipse.', { opciones: [['rectangulo', 'Rectángulo'], ['elipse', 'Elipse']] })
  if (es('menu', 'menu_contextual', 'barra_herramientas')) fila('Contenido', 'elementos', 'Elementos', 'menu', 'Abre el editor de menús.')
  if (es('temporizador')) numero('Comportamiento', 'intervalo', 'Intervalo (ms)', 'Cada cuánto se repite. 1000 es un segundo.', 10, 86_400_000)

  if (ficha.dato) {
    fila('Datos', 'campo', 'Campo', 'lista', tabla ? `Campo de «${tabla.nombre}» en el que se guarda.` : 'Para guardar este dato, elige la tabla en las propiedades del formulario.', {
      opciones: [['', 'Ninguno'], ...lista(tabla?.columnas.map((k) => k.nombre) ?? [])], poner: (o, v) => (o.campo = nada(v)),
    })
    if (puedeFaltar(c)) {
      fila('Validación', 'obligatorio', 'Obligatorio', 'si', 'No se puede guardar si está vacío.')
      if (c.obligatorio) fila('Validación', 'avisoVacio', 'Mensaje si está vacío', 'texto', 'Vacío: «Este dato es obligatorio.»', { poner: (o, v) => (o.avisoVacio = nada(v)) })
      fila('Validación', 'avisoInvalido', 'Mensaje si no es válido', 'texto', 'Vacío: el programa explica qué falta.', { poner: (o, v) => (o.avisoInvalido = nada(v)) })
      fila('Validación', 'reglas', 'Reglas', 'reglas', 'Lo que debe cumplir el dato. Se revisan al salir del control y al guardar, si no está vacío.', { leer: (o) => o.reglas ?? [], poner: (o, v: Regla[]) => (o.reglas = v.length ? v : undefined) })
    }
    if (es('casilla', 'interruptor'))
      fila('Datos', 'inicial', 'Valor inicial', 'lista', 'Al empezar un registro.', { opciones: [['', 'Sin marcar'], ['true', 'Marcado']], poner: (o, v) => (o.inicial = nada(v)) })
    else
      fila('Datos', 'inicial', 'Valor inicial', 'texto', es('fecha', 'hora', 'fecha_hora', 'calendario') ? 'Al empezar un registro. Escribe «hoy» para la fecha del día.' : 'Al empezar un registro.', { poner: (o, v) => (o.inicial = nada(v)) })
  }
  if ((ficha.dato && !es('casilla', 'interruptor', 'casillas', 'texto_rico', 'archivo')) || es('etiqueta'))
    fila('Datos', 'calculo', 'Calculado', 'formula', 'Fórmula que da el valor: ={numCantidad} * {numPrecio}. Con una tabla editable: =SUMA({tblLineas.importe}).', { poner: (o, v) => (o.calculo = nada(v)) })
  if (es('lista', 'lista_visible', 'opciones', 'combo', 'casillas')) {
    fila('Datos', 'relacion', 'Opciones desde', 'lista', 'Tabla de la que salen las opciones.', {
      opciones: [['', 'Escribirlas aquí'], ...lista(tablas.filter((t) => !t.vista).map((t) => t.nombre))],
      leer: (o) => o.relacion?.tabla,
      poner: (o, v) => {
        const t = tablas.find((t) => t.nombre === v)
        o.relacion = t && { tabla: t.nombre, mostrar: campoVisible(t) }
      },
    })
    if (c.relacion)
      fila('Datos', 'mostrar', 'Mostrar', 'lista', 'Campo que se lee en cada opción.', {
        opciones: lista(tablas.find((t) => t.nombre === c.relacion!.tabla)?.columnas.map((k) => k.nombre) ?? []),
        leer: (o) => o.relacion?.mostrar,
        poner: (o, v) => o.relacion && (o.relacion = { ...o.relacion, mostrar: v }),
      })
    else fila('Datos', 'opciones', 'Opciones', 'lineas', 'Una por línea.')
  }
  if (es('texto')) {
    fila('Formato', 'formato', 'Admite', 'lista', 'Lo que se puede escribir en la caja.', { opciones: FORMATOS })
    if (c.formato === 'mascara') fila('Formato', 'mascara', 'Máscara', 'texto', '0: cifra. L: letra. A: letra o cifra. Lo demás aparece solo. Ejemplo: L-00.000.000', { poner: (o, v) => (o.mascara = nada(v)) })
    fila('Formato', 'mayusculas', 'Mayúsculas', 'lista', 'Convierte lo que se escribe.', { opciones: [['', 'Como se escriba'], ['mayusculas', 'Todo en mayúsculas'], ['minusculas', 'Todo en minúsculas']], poner: (o, v) => (o.mayusculas = nada(v) as 'mayusculas') })
  }
  if (es('texto', 'texto_largo')) numero('Formato', 'largo', 'Largo máximo', 'Cantidad de caracteres.', 1, 100_000, 'Sin límite')
  if (es('numero', 'deslizador', 'progreso')) {
    numero('Formato', 'minimo', 'Mínimo', 'Valor más bajo.', undefined, undefined, es('numero') ? 'Sin límite' : '0')
    numero('Formato', 'maximo', 'Máximo', 'Valor más alto.', undefined, undefined, es('numero') ? 'Sin límite' : '100')
  }
  if (es('numero', 'deslizador')) numero('Formato', 'paso', 'Incremento', 'Lo que cambia con cada flecha.', 0.000001, undefined, es('numero') ? 'Libre' : '1')
  if (es('numero')) numero('Formato', 'decimales', 'Decimales', 'Se completan al salir del campo.', 0, 6, 'Los que tenga')

  if (es('rejilla', 'grafico', 'arbol', 'vista_lista'))
    fila('Datos', 'tabla', 'Tabla', 'lista', 'De dónde salen los datos.', {
      opciones: [['', es('arbol') ? 'Escribir las ramas aquí' : 'Elegir…'], ...lista(tablas.map((t) => t.nombre))],
      poner: (o, v) => {
        const t = tablas.find((t) => t.nombre === v)
        o.tabla = t?.nombre
        if (o.tipo === 'rejilla') o.columnas = t ? columnasRejilla(t, tablas) : []
        o.enlace = o.filtro = o.mostrar = o.detalle = o.campoImagen = undefined
        // La relación de la tabla consigo misma es la que forma las ramas.
        o.padre = o.tipo === 'arbol' ? t?.columnas.find((k) => k.referencia === t.nombre)?.nombre : undefined
        if (o.tipo === 'vista_lista' || o.tipo === 'arbol') o.mostrar = t && campoVisible(t)
        if (o.grafico) Object.assign(o.grafico, { grupo: '', campo: null, periodo: null, relacion: undefined })
      },
    })
  const propia = tablas.find((t) => t.nombre === c.tabla)
  if (es('rejilla')) {
    if (propia) fila('Datos', 'columnas', 'Columnas', 'columnas', 'Campos que se muestran y su título.')
    fila('Datos', 'editable', 'Editable', 'si', 'Se escribe directamente en la tabla, como en una hoja de cálculo.')
    if (!c.enlace || !c.editable) fila('Datos', 'buscador', 'Buscador', 'si', 'Caja para buscar sobre la tabla.')
    if (c.editable) {
      fila('Comportamiento', 'sinAgregar', 'Impedir añadir filas', 'si', 'Solo se cambian las que hay.')
      fila('Comportamiento', 'sinBorrar', 'Impedir quitar filas', 'si', 'No aparece el botón de quitar.')
    }
  }
  if (es('arbol') && !c.tabla) fila('Datos', 'opciones', 'Ramas', 'lineas', 'Una por línea. Con espacios delante, depende de la anterior.')
  if (propia && es('arbol', 'vista_lista')) {
    const campos = lista(propia.columnas.map((k) => k.nombre))
    fila('Datos', 'mostrar', 'Mostrar', 'lista', 'Campo que se lee en cada registro.', { opciones: campos })
    if (es('arbol')) fila('Datos', 'padre', 'Depende de', 'lista', 'Campo que señala el registro del que cuelga cada uno.', { opciones: [['', 'Ninguno'], ...campos], poner: (o, v) => (o.padre = nada(v)) })
    else {
      fila('Datos', 'detalle', 'Segunda línea', 'lista', 'Otro campo, debajo y en gris.', { opciones: [['', 'Ninguna'], ...campos], poner: (o, v) => (o.detalle = nada(v)) })
      fila('Datos', 'campoImagen', 'Imagen', 'lista', 'Campo con una imagen guardada en la base.', { opciones: [['', 'Ninguna'], ...campos], poner: (o, v) => (o.campoImagen = nada(v)) })
    }
  }
  if (propia && es('rejilla', 'arbol', 'vista_lista')) {
    if (tabla) fila('Datos', 'enlace', 'Solo los de este registro', 'lista', `Campo de «${propia.nombre}» que señala al registro de «${tabla.nombre}». Así, una factura enseña solo sus líneas.`, {
      opciones: [['', 'No, todos'], ...lista(propia.columnas.filter((k) => !k.clave).map((k) => k.nombre))], poner: (o, v) => (o.enlace = nada(v)),
    })
    fila('Datos', 'filtro', 'Filtro', 'condiciones_tabla', 'Qué registros se ven. El valor puede ser un control: {txtBuscar}. Si está vacío, no filtra.', {
      leer: (o) => o.filtro ?? { unir: 'todas', lista: [] }, poner: (o, v) => (o.filtro = v.lista.length ? v : undefined),
    })
  }
  if (c.grafico) {
    const g = c.grafico
    const graf = (id: keyof Grafico, nombre: string, tipo: Fila<Control>['tipo'], ayuda: string, extra: Partial<Fila<Control>> = {}) =>
      fila('Datos', `grafico.${id}`, nombre, tipo, ayuda, { leer: (o) => o.grafico?.[id], poner: (o, v) => o.grafico && Object.assign(o.grafico, { [id]: v }), ...extra })
    graf('forma', 'Forma', 'lista', 'Tipo de gráfico.', { opciones: [['barras', 'Barras'], ['horizontales', 'Barras horizontales'], ['lineas', 'Líneas'], ['area', 'Área'], ['circular', 'Circular'], ['anillo', 'Anillo']] })
    if (propia) {
      const tipoDe = (n: string) => propia.columnas.find((k) => k.nombre === n)?.tipo ?? ''
      graf('grupo', 'Agrupar por', 'lista', 'Campo que forma cada barra o porción.', {
        opciones: [['', 'Elegir…'], ...lista(propia.columnas.map((k) => k.nombre))],
        poner: (o, v) => {
          const col = propia.columnas.find((k) => k.nombre === v)
          Object.assign(o.grafico!, { grupo: v, periodo: tipoDe(v).startsWith('fecha') ? 'mes' : null, relacion: col && relacionDe(col, tablas) })
        },
      })
      if (tipoDe(g.grupo).startsWith('fecha')) graf('periodo', 'Periodo', 'lista', 'Cómo se agrupan las fechas.', { opciones: [['dia', 'Día'], ['mes', 'Mes'], ['anio', 'Año']] })
      graf('calculo', 'Calcular', 'lista', 'Lo que mide el gráfico.', { opciones: [['contar', 'Cantidad de registros'], ['sumar', 'Suma'], ['promedio', 'Promedio'], ['minimo', 'Mínimo'], ['maximo', 'Máximo']] })
      if (g.calculo !== 'contar')
        graf('campo', 'Del campo', 'lista', 'Campo numérico que se calcula.', {
          opciones: [['', 'Elegir…'], ...lista(propia.columnas.filter((k) => ['entero', 'decimal'].includes(k.tipo)).map((k) => k.nombre))], poner: (o, v) => (o.grafico!.campo = v || null),
        })
      graf('porValor', 'De mayor a menor', 'si', 'Ordena por el valor.')
      graf('limite', 'Máximo de grupos', 'numero', 'Los demás no se muestran.', { poner: (o, v) => (o.grafico!.limite = entre(Math.round(v ?? 12), 1, 1000)) })
      graf('cadaSegundos', 'Releer cada (s)', 'numero', '0: solo cuando cambian los datos en la aplicación.', { poner: (o, v) => (o.grafico!.cadaSegundos = Math.max(0, Math.round(v ?? 0))) })
    }
  }

  if (ficha.dato || es('boton', 'enlace', 'navegador', 'temporizador', 'pestanas', 'menu', 'menu_contextual', 'barra_herramientas', 'rejilla', 'vista_lista', 'divisor'))
    fila('Comportamiento', 'activo', es('temporizador') ? 'En marcha' : 'Activo', 'si', es('temporizador') ? 'Empieza al abrir el formulario. También se controla con las acciones Activar y Desactivar.' : 'Se puede usar.')
  if (!es('temporizador', 'menu_contextual')) fila('Comportamiento', 'visible', 'Visible', 'si', 'Se ve al abrir el formulario.')
  if (es('texto', 'texto_largo', 'texto_rico', 'numero', 'fecha', 'hora', 'fecha_hora', 'combo', 'casillas', 'archivo')) fila('Comportamiento', 'soloLectura', 'Solo lectura', 'si', 'Se ve y se puede copiar, pero no cambiar.')
  if (es('texto', 'texto_largo', 'texto_rico', 'numero', 'lista', 'combo', 'archivo')) fila('Comportamiento', 'ayuda', 'Texto de ayuda', 'texto', 'Aparece en gris mientras está vacío.', { poner: (o, v) => (o.ayuda = nada(v)) })
  if (ficha.bandeja) return r
  if (ficha.dato || es('etiqueta', 'imagen', 'rejilla', 'vista_lista')) fila('Comportamiento', 'arrastrable', 'Se puede arrastrar', 'si', 'Hasta un control que tenga el evento «Al soltar encima».')

  fila('Comportamiento', 'sugerencia', 'Sugerencia', 'texto', 'Aparece al dejar el ratón encima.', { poner: (o, v) => (o.sugerencia = nada(v)) })
  fila('Comportamiento', 'menu', 'Menú contextual', 'lista', 'Se abre con el botón derecho.', {
    opciones: [['', 'Ninguno'], ...f.controles.filter((o) => o.tipo === 'menu_contextual').map((o): [string, string] => [o.id, o.nombre])], poner: (o, v) => (o.menu = nada(v)),
  })

  if (es('etiqueta', 'boton'))
    fila('Apariencia', 'estilo', 'Estilo', 'lista', 'Aspecto preparado, según el tema.', {
      opciones: es('boton') ? [['normal', 'Normal'], ['principal', 'Principal'], ['peligro', 'Peligro']] : [['normal', 'Normal'], ['titulo', 'Título'], ['secundario', 'Secundario']],
    })
  if (!es('separador', 'figura', 'imagen', 'navegador')) aspecto('colorTexto', es('progreso') ? 'Color de avance' : 'Color de texto', 'color', 'Vacío: el del tema.')
  if (!es('separador', 'deslizador')) aspecto('colorFondo', 'Color de fondo', 'color', 'Vacío: el del tema.')
  if (!SIN_TEXTO.includes(c.tipo)) {
    aspecto('fuente', 'Fuente', 'lista', 'Tipo de letra.', { opciones: FUENTES })
    aspecto('tamano', 'Tamaño de letra', 'numero', 'En píxeles.', { min: 6, max: 200, vacio: 'El del tema' })
    aspecto('negrita', 'Negrita', 'si', 'Letra gruesa.')
    aspecto('cursiva', 'Cursiva', 'si', 'Letra inclinada.')
    aspecto('subrayado', 'Subrayado', 'si', 'Línea bajo el texto.')
    aspecto('alineacion', 'Alineación', 'lista', 'Posición del texto.', { opciones: [['', 'La habitual'], ['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha']] })
  }
  aspecto('borde', es('separador') ? 'Trazo' : 'Borde', 'lista', 'Tipo de línea.', { opciones: es('separador') ? BORDES.filter(([k]) => !['ninguno', 'hundido', 'relieve'].includes(k)) : BORDES })
  aspecto('colorBorde', es('separador') ? 'Color' : 'Color de borde', 'color', 'Vacío: el del tema.')
  aspecto('anchoBorde', es('separador') ? 'Grosor' : 'Grosor de borde', 'numero', 'En píxeles.', { min: 0, max: 40, vacio: '1' })
  if (!es('separador')) {
    aspecto('redondeo', 'Esquinas', 'numero', 'Redondeo en píxeles. 0: rectas.', { min: 0, max: 200, vacio: 'Las del tema' })
    aspecto('sombra', 'Sombra', 'lista', 'Sombra exterior.', { opciones: [['', 'La habitual'], ['ninguna', 'Ninguna'], ['suave', 'Suave'], ['fuerte', 'Fuerte']] })
    aspecto('opacidad', 'Opacidad (%)', 'numero', '100: sin transparencia.', { min: 0, max: 100, vacio: '100' })
    aspecto('relleno', 'Relleno', 'numero', 'Espacio entre el borde y el contenido.', { min: 0, max: 200, vacio: 'El habitual' })
  }
  fila('Apariencia', 'cursor', 'Cursor', 'lista', 'Puntero del ratón sobre el control.', { opciones: CURSORES, poner: (o, v) => (o.cursor = nada(v)) })

  for (const [k, n] of [['x', 'X'], ['y', 'Y'], ['ancho', 'Ancho'], ['alto', 'Alto']] as const) {
    const min = k === 'x' || k === 'y' ? 0 : 8
    fila('Diseño', k, n, 'numero', 'En píxeles.', { min, poner: (o, v) => encajar(f, o, { [k]: Math.max(min, Math.round(v ?? o[k])) }) })
  }
  fila('Diseño', 'anclas', 'Anclas', 'anclas', 'Bordes a los que queda sujeto. Con dos opuestos, se estira al agrandar la ventana.')
  fila('Diseño', 'orden', 'Orden de tabulación', 'numero', 'Posición al recorrer el formulario con el tabulador.', {
    min: 1, max: f.controles.length, leer: (o) => f.controles.indexOf(o) + 1,
    poner: (o, v) => {
      f.controles.splice(f.controles.indexOf(o), 1)
      f.controles.splice(entre(Math.round(v ?? 1), 1, f.controles.length + 1) - 1, 0, o)
    },
  })
  if (es('rejilla', 'arbol', 'vista_lista') && !c.editable)
    fila('Comportamiento', 'alAbrir', 'Abrir al hacer doble clic', 'lista', 'Formulario que recibe el registro.', { opciones: [['', 'Ninguno'], ...p.formularios.map((o): [string, string] => [o.id, o.nombre])], poner: (o, v) => (o.alAbrir = nada(v)) })
  return r
}

/** Las casillas y los valores que se arrastran siempre tienen un dato. */
const puedeFaltar = (c: Control) => CATALOGO[c.tipo].dato && !['casilla', 'interruptor', 'progreso', 'deslizador', 'color'].includes(c.tipo)

export function eventosControl(c: Control): Fila<Control>[] {
  const r: Fila<Control>[] = []
  const evento = (id: (typeof EVENTOS_CONTROL)[number], nombre: string, ayuda: string) =>
    r.push({ cat: 'Eventos', id, nombre, tipo: 'acciones', ayuda, leer: (o) => o[id] ?? [], poner: (o, v: Accion[]) => (o[id] = v) })
  const dato = CATALOGO[c.tipo].dato
  if (c.tipo === 'temporizador') evento('clic', 'En cada tick', 'Al cumplirse el intervalo. Se repite mientras el temporizador esté en marcha.')
  else if (['boton', 'enlace', 'etiqueta', 'imagen', 'figura'].includes(c.tipo)) evento('clic', 'Al pulsar', 'Al hacer clic en el control.')
  if (dato && c.tipo !== 'progreso') evento('cambio', 'Al cambiar', 'Cuando cambia el valor.')
  if (puedeFaltar(c)) {
    evento('siVacio', 'Si queda vacío', 'Al salir del control sin haber puesto un dato.')
    evento('siInvalido', 'Si no es válido', 'Al salir del control con un dato que no cumple su formato, sus límites o sus reglas.')
    evento('siValido', 'Si es válido', 'Al salir del control con un dato correcto.')
  }
  if ((dato && c.tipo !== 'progreso') || c.tipo === 'boton') {
    evento('entrar', 'Al entrar', 'Cuando el cursor llega al control.')
    evento('salir', 'Al salir', 'Cuando el cursor deja el control.')
  }
  if (['etiqueta', 'imagen', 'figura', 'lista_visible', 'panel'].includes(c.tipo)) evento('dobleClic', 'Al hacer doble clic', 'Con dos clics seguidos.')
  if (c.tabla && ['rejilla', 'arbol', 'vista_lista'].includes(c.tipo)) evento('elegirFila', 'Al elegir un registro', `Sus datos se citan como {${c.nombre}.campo}.`)
  if (CATALOGO[c.tipo].bandeja || ['menu', 'barra_herramientas', 'barra_estado'].includes(c.tipo)) return r
  if ((dato && c.tipo !== 'progreso') || ['boton', 'rejilla', 'vista_lista'].includes(c.tipo)) evento('tecla', 'Al pulsar una tecla', '{tecla} dice cuál: Intro, Esc, F2, a, Ctrl+s…')
  evento('ratonEntrar', 'Al llegar el ratón', 'Cuando el puntero entra en el control.')
  evento('ratonSalir', 'Al irse el ratón', 'Cuando el puntero sale del control.')
  evento('ratonMover', 'Al mover el ratón', 'Mientras el puntero se mueve por encima, hasta diez veces por segundo.')
  evento('alSoltar', 'Al soltar encima', 'Cuando se arrastra hasta aquí otro control. {soltado} es su valor.')
  return r
}

export function filasFormulario(p: Proyecto, f: Formulario, tablas: Tabla[]): Fila<Formulario>[] {
  const r: Fila<Formulario>[] = []
  const v = ventanaDe(f)
  const fila = (cat: string, id: string, nombre: string, tipo: Fila<Formulario>['tipo'], ayuda: string, extra: Partial<Fila<Formulario>> = {}) =>
    r.push({ cat, id, nombre, tipo, ayuda, leer: (o) => o[id as keyof Formulario], poner: (o, v) => ((o as any)[id] = v), ...extra })
  const ventana = (id: keyof Ventana, nombre: string, tipo: Fila<Formulario>['tipo'], ayuda: string, extra: Partial<Fila<Formulario>> = {}) =>
    fila('Ventana', `ventana.${id}`, nombre, tipo, ayuda, { leer: (o) => ventanaDe(o)[id], poner: (o, x) => (o.ventana = { ...ventanaDe(o), [id]: x }), ...extra })
  const forms = (vacio: string): [string, string][] => [['', vacio], ...completar(p, f).controles.filter((c) => c.tipo === 'menu_contextual').map((c): [string, string] => [c.id, c.nombre])]

  fila('Diseño', 'nombre', 'Nombre', 'nombre', 'Identifica el formulario dentro del proyecto.')
  fila('Ventana', 'titulo', 'Título', 'texto', 'Se lee en la barra de título y en el menú.')
  ventana('rotulo', 'Barra de título', 'lista', 'Qué se escribe en la ventana.', { opciones: [['formulario', 'Título del formulario'], ['aplicacion', 'Nombre de la aplicación'], ['ambos', 'Título - Aplicación']] })
  ventana('icono', 'Icono', 'icono', 'Sin elegir, se usa el de la aplicación.')
  ventana('borde', 'Tipo de borde', 'lista', 'Si se puede cambiar el tamaño de la ventana.', { opciones: [['redimensionable', 'Redimensionable'], ['fija', 'Tamaño fijo'], ['sin_borde', 'Sin borde ni título']] })
  ventana('minimizar', 'Botón minimizar', 'si', 'Se puede minimizar.')
  if (v.borde === 'redimensionable') ventana('maximizar', 'Botón maximizar', 'si', 'Se puede maximizar.')
  ventana('estado', 'Estado inicial', 'lista', 'Cómo aparece al abrirse.', { opciones: [['normal', 'Normal'], ['maximizada', 'Maximizada']] })
  ventana('siempreEncima', 'Siempre encima', 'si', 'Queda delante de las demás ventanas.')
  ventana('apertura', 'Se abre', 'lista', 'Cuando lo abre otro formulario.', { opciones: [['ventana', 'En su propia ventana'], ['dentro', 'Dentro de la que lo abre']] })
  if (v.apertura === 'ventana') ventana('modal', 'Bloquea la anterior', 'si', 'Hay que cerrarlo para volver al formulario que lo abrió.')

  const medida = (id: 'ancho' | 'alto', nombre: string, min: number) =>
    fila('Diseño', id, nombre, 'numero', 'Medida del contenido. Los menús y las barras se suman aparte.', { min, max: 5000, poner: (o, x) => {
      const n = entre(Math.round(x ?? o[id]), min, 5000)
      redimensionar(o, id === 'ancho' ? n : o.ancho, id === 'alto' ? n : o.alto)
    } })
  medida('ancho', 'Ancho', 80)
  medida('alto', 'Alto', 40)
  if (v.borde === 'redimensionable') {
    ventana('anchoMinimo', 'Ancho mínimo', 'numero', 'Hasta dónde se puede encoger.', { cat: 'Diseño', min: 80, max: 5000, vacio: '160' })
    ventana('altoMinimo', 'Alto mínimo', 'numero', 'Hasta dónde se puede encoger.', { cat: 'Diseño', min: 40, max: 5000, vacio: '120' })
  }
  const posibles = p.formularios.filter((o) => o.id !== f.id && !heredaDe(p, o, f.id))
  if (posibles.length) fila('Diseño', 'base', 'Hereda de', 'lista', 'Lleva los controles y las acciones de otro formulario. Lo que cambies allí cambia también aquí.', {
    opciones: [['', 'Ninguno'], ...posibles.map((o): [string, string] => [o.id, o.nombre])], poner: (o, x) => (o.base = nada(x)) })
  fila('Datos', 'tabla', 'Tabla que edita', 'lista', 'Tabla en la que guardan sus controles.', { opciones: [['', antepasados(p, f).findLast((o) => o.tabla) ? 'La que hereda' : 'Ninguna'], ...tablas.filter((t) => !t.vista).map((t): [string, string] => [t.nombre, t.nombre])], poner: (o, x) => (o.tabla = x || null) })
  fila('Apariencia', 'colorFondo', 'Color de fondo', 'color', 'Vacío: el del tema.', { poner: (o, x) => (o.colorFondo = nada(x)) })
  fila('Comportamiento', 'enMenu', 'Aparece en el menú', 'si', 'En la navegación lateral de la aplicación.')
  fila('Comportamiento', 'inicio', 'Formulario de inicio', 'si', 'El primero que se abre.', { leer: (o) => p.inicio === o.id, poner: (o, x) => (p.inicio = x ? o.id : null) })
  fila('Comportamiento', 'menu', 'Menú contextual', 'lista', 'Se abre con el botón derecho en el fondo.', { opciones: forms('Ninguno'), poner: (o, x) => (o.menu = nada(x)) })
  return r
}

const DEL_FORMULARIO: Record<(typeof EVENTOS_FORMULARIO)[number], [string, string]> = {
  alAbrirse: ['Al abrirse', 'Una vez, cuando aparece el formulario.'],
  antesGuardar: ['Antes de guardar', 'Antes de comprobar los datos. Con «Terminar aquí», no se guarda.'],
  alGuardar: ['Después de guardar', 'Cuando el registro ya está guardado.'],
  alCerrarse: ['Al cerrarse', 'Antes de cerrar el formulario. Con «Terminar aquí», no se cierra.'],
  alError: ['Si ocurre un error', 'Cuando algo falla y ninguna acción «Intentar» lo atiende. {error} es lo que pasó. Sin acciones, se muestra un aviso.'],
}
export const eventosFormulario = (): Fila<Formulario>[] =>
  EVENTOS_FORMULARIO.map((id) => ({ cat: 'Eventos', id, nombre: DEL_FORMULARIO[id][0], tipo: 'acciones', ayuda: DEL_FORMULARIO[id][1], leer: (o) => o[id] ?? [], poner: (o, v) => (o[id] = v) }))
