<script lang="ts">
  import { comparar, Decimal, fijo, leerNumero } from '../nucleo/decimal'
  import { invoke } from '@tauri-apps/api/core'
  import { onMount, tick, untrack } from 'svelte'
  import { claveDe, datos, Lote, mensajeError, mostrar, type Datos, type Filtro } from '../nucleo/api'
  import { componer, Corte, ejecutar, Fallo, fechaDeHoy, probar, todosLosElementos, valorDeTexto, type Ambito, type Entorno, type Evento, type Lectura } from '../nucleo/acciones'
  import { avisar, dialogo, notar, preguntar } from '../nucleo/avisos.svelte'
  import { deBase } from '../nucleo/codigo/base'
  import { rutinaDe, unidadesDelFormulario } from '../nucleo/codigo/eventos'
  import { Detenido, FalloCodigo } from '../nucleo/codigo/maquina'
  import type { Puente } from '../nucleo/codigo/pantalla'
  import { leerFecha, simple, type Dato as DatoCodigo } from '../nucleo/codigo/valores'
  import { deBloque, type Abierta, type CodigoVentana } from '../nucleo/codigo/ventana'
  import BarraHerramientas from '../nucleo/BarraHerramientas.svelte'
  import BarraMenu from '../nucleo/BarraMenu.svelte'
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { Detalle } from '../nucleo/detalle.svelte'
  import { esAtajo, fallo } from '../nucleo/formato'
  import { esFormula, evaluar } from '../nucleo/formula'
  import { globales, ponerGlobal } from '../nucleo/globales.svelte'
  import { posicion } from '../nucleo/geometria'
  import { anotar, type Depurar } from './depurador'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { leerFechaIso } from '../nucleo/valores'
  import { CATALOGO, seVe, ventanaDe, type Accion, type Columna, type Control, type ElementoMenu, type Fila, type Formulario, type Permiso, type Procedimiento, type Regla, type Tabla, type Valor } from '../nucleo/modelo'

  interface Props {
    formulario: Formulario
    tablas: Tabla[]
    /** Registro que se edita; sin él, se crea uno nuevo. */
    registro?: Fila | null
    refresco: number
    /** Va en un diálogo y no en su propia ventana. */
    dentro?: boolean
    /** Controles y variables que se rellenan al abrir. */
    inicio?: Record<string, string>
    procedimientos?: Procedimiento[]
    permisos?: Permiso[]
    usuario?: { usuario: string; nombre: string; rol: string } | null
    /** Al depurar, se consulta antes de cada acción. */
    /** Lee el registro con el que se abre otro formulario. */
    buscarRegistro: (formulario: string, clave: string) => Promise<Fila>
    depurar?: Depurar
    /** El código del proyecto en marcha. Sin él, solo hay bloques. */
    codigo?: CodigoVentana
    alTitular?: (titulo: string) => Promise<void> | void
    alAbrir: (formulario: string, registro: Fila | null, inicio?: Record<string, string>) => void
    /** Usuarios, contraseña y cierre de sesión, que son de toda la aplicación. */
    alAdministrar: (a: 'usuarios' | 'cambiar_clave' | 'cerrar_sesion') => Promise<void> | void
    alCerrar: () => void
    alCambiarDatos: () => void
    alEditar?: (hayCambios: boolean) => void
  }
  let { formulario: f, tablas, registro = null, refresco, dentro = false, inicio, procedimientos = [], permisos = ['ver', 'crear', 'cambiar', 'eliminar'], usuario = null, buscarRegistro, depurar, codigo, alTitular, alAbrir, alAdministrar, alCerrar, alCambiarDatos, alEditar }: Props = $props()

  const tabla = $derived(tablas.find((t) => t.nombre === f.tabla))
  const clave = $derived(claveDe(tabla)?.nombre)
  let original = $state.raw<Fila | null>(untrack(() => registro))
  let valores = $state<Fila>(untrack(() => ({ ...(registro ?? vacio()) })))
  /** Valor de los controles que no guardan en la tabla. */
  let locales = $state<Record<string, Valor>>(untrack(() => Object.fromEntries(f.controles.filter((c) => CATALOGO[c.tipo].dato && !c.campo).map((c) => [c.id, inicialDe(c)]))))
  /** Lo que las acciones han cambiado de cada control. */
  let cambios = $state<Record<string, Partial<Control>>>({})
  let paginas = $state<Record<string, number>>({})
  /** Lo que le falta al dato de cada control para poder guardarlo. */
  let errores = $state<Record<string, string>>({})
  /** Valor de las variables que crean las acciones. */
  let variables = $state<Record<string, Valor>>({})
  /** Registro elegido en cada tabla, árbol o lista. */
  let elegidas = $state<Record<string, Fila>>({})
  let divisiones = $state<Record<string, number>>({})
  const detalles: Record<string, Detalle> = untrack(() => Object.fromEntries(
    f.controles.filter((c) => c.tipo === 'rejilla' && c.editable).map((c) => [c.id, new Detalle(() => vivo(c.id) ?? c, () => tablas, (n) => leer(n, {}))]),
  ))
  const base = $derived({ ancho: f.ancho, alto: f.alto, controles: f.controles, divisiones })
  const puede = $derived({ crear: permisos.includes('crear'), cambiar: permisos.includes('cambiar'), eliminar: permisos.includes('eliminar') })
  let editado = false
  let contextual = $state<{ control: Control; x: number; y: number } | null>(null)
  let contenedor: HTMLElement
  /** El código de este formulario, desde que está preparado. */
  let abierta: Abierta | undefined
  let titulo = untrack(() => f.titulo)
  const atiende = (evento: Evento, c?: Control, e?: ElementoMenu) => !!codigo && codigo.atiende(abierta, rutinaDe(evento, c, e))
  const ocupados = new Set<string>()
  let abierto = true
  let guardando = false

  const vivos = $derived(f.controles.map((c) => (cambios[c.id] ? { ...c, ...cambios[c.id] } : c)))
  const vivo = (id: string | undefined) => vivos.find((c) => c.id === id)
  const barra = (tipo: Control['tipo']) => vivos.find((c) => c.tipo === tipo && c.visible)
  const pagina = (id: string) => paginas[id] ?? 0
  const valorDe = (c: Control): Valor => (c.campo ? valores[c.campo] : locales[c.id]) ?? null
  const poder = (lista: ElementoMenu[], activo: boolean): ElementoMenu[] => (activo ? lista : lista.map((e) => ({ ...e, activo: false })))

  function ahora() {
    const d = new Date()
    const n = (v: number) => String(v).padStart(2, '0')
    return { fecha: fechaDeHoy(d), hora: `${n(d.getHours())}:${n(d.getMinutes())}`, segundos: n(d.getSeconds()) }
  }
  function convertir(c: Control, v: string): Valor {
    if (v && ['fecha', 'calendario', 'fecha_hora'].includes(c.tipo)) v = leerFechaIso(v)?.replace(' ', 'T').slice(0, 16) ?? v
    if (v && (c.tipo === 'fecha' || c.tipo === 'calendario')) v = v.slice(0, 10)
    if (v && c.tipo === 'fecha_hora' && /^\d{4}-\d\d-\d\d$/.test(v)) v += 'T00:00'
    if (c.tipo === 'casilla' || c.tipo === 'interruptor') return ['true', 'sí', 'si', '1'].includes(v.trim().toLowerCase())
    if (v === '') return null
    if (['hoy', 'ahora'].includes(v.toLowerCase())) {
      const { fecha, hora } = ahora()
      if (c.tipo === 'fecha' || c.tipo === 'calendario') return fecha
      if (c.tipo === 'hora') return hora
      if (c.tipo === 'fecha_hora') return `${fecha}T${hora}`
    }
    return v
  }
  function inicialDe(c: Control): Valor {
    return convertir(c, c.inicial ?? '')
  }
  // Una casilla sin marcar vale «no», no «sin dato».
  function vacio(): Fila {
    return Object.fromEntries(f.controles.filter((c) => CATALOGO[c.tipo].dato && c.campo).map((c) => [c.campo!, inicialDe(c)]).filter(([, v]) => v !== null))
  }

  function marcar(si: boolean) {
    editado = si
    alEditar?.(si)
  }
  const esperas: Record<string, ReturnType<typeof setTimeout>> = {}
  const tocados = new Set<string>()
  function cambiar(c: Control, v: Valor) {
    if (c.campo) {
      valores[c.campo] = v
      marcar(true)
    } else locales[c.id] = v
    delete errores[c.id]
    tocados.add(c.id)
    if (!c.cambio?.length && !atiende('cambio', c)) return
    // Al escribir no se actúa en cada tecla, sino al hacer una pausa.
    clearTimeout(esperas[c.id])
    const seguido = ['texto', 'texto_largo', 'texto_rico', 'numero', 'deslizador'].includes(c.tipo)
    esperas[c.id] = setTimeout(() => evento('cambio', c.cambio, `cambio-${c.id}`, c), seguido ? 350 : 0)
  }

  /** Enseña la pestaña en la que está un control. */
  function descubrir(c: Control) {
    for (let k: Control | undefined = c; k?.dentro; k = f.controles.find((o) => o.id === k!.dentro!.id)) paginas[k.dentro.id] = k.dentro.pagina
  }

  /** Motivo por el que no vale el dato de un control, contando sus reglas. */
  function motivo(c: Control, ambito: Ambito = {}): string | null {
    const cumple = (r: Regla) => probar(r.operador, valorDe(c), valorDeTexto(r.valor, (n) => leer(n, ambito)))
    return CATALOGO[c.tipo].dato ? fallo(c, valorDe(c), cumple) : null
  }
  /** Revisa todos los controles que se ven, marca los que fallan y lleva al primero. */
  async function validar() {
    const revisados = vivos.filter((c) => CATALOGO[c.tipo].dato && seVe(f, c, (id) => dentroDe(c, id), (k) => vivo(k.id)!.visible))
    const malos = revisados.map((c) => [c, motivo(c)] as const).filter(([, m]) => m)
    errores = Object.fromEntries(malos.map(([c, m]) => [c.id, m!]))
    if (!malos.length) return
    await enfocar(malos[0][0])
    throw new Fallo(malos.length === 1 ? malos[0][1]! : `Hay ${malos.length} datos por corregir. ${malos[0][1]}`)
  }
  async function enfocar(c: Control) {
    descubrir(c)
    await tick()
    contenedor?.querySelector<HTMLElement>(`[data-control="${c.id}"] :is(input, select, textarea, button, [contenteditable=true], [tabindex='0']):not(:disabled)`)?.focus()
  }

  async function guardar(callado = false, ambito: Ambito = {}) {
    if (!tabla) throw new Fallo('Este formulario no tiene una tabla en la que guardar.')
    // Dos pulsaciones seguidas crearían dos registros.
    if (guardando) throw new Corte('detener')
    guardando = true
    try {
      exigir(original ? 'cambiar' : 'crear')
      await ejecutar(f.antesGuardar ?? [], entorno, { lote: ambito.lote })
      if (!(await conCodigo('antesGuardar', [], ambito))) throw new Corte('detener')
      await validar()
      for (const d of enlazados()) d.validar()
      await Lote.hacer(ambito.lote, escribir)
    } finally {
      guardando = false
    }
    if (!callado) notar('Guardado')
    await ejecutar(f.alGuardar ?? [], entorno, { lote: ambito.lote })
    await conCodigo('alGuardar', [], ambito)
  }
  const enlazados = () => f.controles.filter((c) => c.enlace && detalles[c.id]).map((c) => detalles[c.id])
  const NOMBRE_PERMISO: Record<Permiso, string> = { ver: 'ver esta pantalla', crear: 'crear registros', cambiar: 'cambiar registros', eliminar: 'eliminar registros' }
  function exigir(p: Permiso) {
    if (!permisos.includes(p)) throw new Fallo(`No tienes permiso para ${NOMBRE_PERMISO[p]}.`)
  }
  /** El registro y sus tablas enlazadas, en la misma transacción. */
  async function escribir(lote: Lote) {
    if (!tabla) return
    const antes = { original, valores: $state.snapshot(valores) as Fila, editado }
    lote.alDeshacer(() => {
      original = antes.original
      valores = antes.valores
      marcar(antes.editado)
    })
    const datos = lote.datos
    const nuevos: Fila = {}
    for (const c of f.controles) {
      if (!CATALOGO[c.tipo].dato || !c.campo) continue
      const v = valores[c.campo] ?? null
      if (original ? v !== (original[c.campo] ?? null) : v !== null) nuevos[c.campo] = v
    }
    // El código también puede cambiar un campo que no está en la pantalla.
    for (const k of tabla.columnas) {
      if (k.nombre in nuevos || f.controles.some((c) => c.campo === k.nombre && CATALOGO[c.tipo].dato)) continue
      const v = valores[k.nombre] ?? null
      if (v !== (original?.[k.nombre] ?? null)) nuevos[k.nombre] = v
    }
    if (original && clave) {
      if (Object.keys(nuevos).length) original = await datos.actualizar(tabla.nombre, original[clave], nuevos)
    } else {
      original = await datos.insertar(tabla.nombre, nuevos)
    }
    for (const d of enlazados()) {
      if (!clave) throw new Fallo(`La tabla «${tabla.nombre}» necesita un campo clave.`)
      await d.guardar(datos, original[clave], lote)
    }
    valores = { ...original }
    marcar(false)
    lote.alConfirmar(alCambiarDatos)
  }
  /** Página del contenedor en la que está el control, para no descartarlo por estar en otra pestaña. */
  function dentroDe(c: Control, contenedor: string): number {
    for (let k: Control | undefined = c; k?.dentro; k = f.controles.find((o) => o.id === k!.dentro!.id)) if (k.dentro.id === contenedor) return k.dentro.pagina
    return 0
  }

  async function eliminar(callado = false, ambito: Ambito = {}) {
    if (!tabla || !clave) throw new Fallo('Este formulario no tiene registros que eliminar.')
    if (!original) throw new Fallo('Este registro todavía no se ha guardado.')
    exigir('eliminar')
    if (!callado && !(await preguntar('Eliminar registro', 'El registro se borrará de forma definitiva.', 'Eliminar', true))) throw new Corte('detener')
    const suya = original[clave]
    const antes = { original, valores: $state.snapshot(valores) as Fila }
    await Lote.hacer(ambito.lote, async (l) => {
      // Primero lo que depende de él: de otro modo, la base no deja borrarlo.
      for (const d of enlazados()) {
        const t = d.tabla
        const k = claveDe(t)?.nombre
        const enlace = f.controles.find((c) => detalles[c.id] === d)!.enlace!
        if (t && k) for (const fila of await l.datos.todas(t.nombre, { condiciones: [{ campo: enlace, operador: 'igual', valor: String(suya) }] })) await l.datos.eliminar(t.nombre, fila[k])
      }
      await l.datos.eliminar(tabla.nombre, suya)
      l.alDeshacer(() => ({ original, valores } = antes))
      limpiar()
      l.alConfirmar(alCambiarDatos)
    })
    if (!callado) notar('Registro eliminado')
  }

  function limpiar() {
    original = null
    valores = vacio()
    errores = {}
    tocados.clear()
    marcar(false)
  }

  async function descartar() {
    if (editado && !(await preguntar('Hay cambios sin guardar', 'Si continúas, se perderán.', 'Descartar cambios', true))) throw new Corte('detener')
  }

  async function navegar(a: 'primero' | 'anterior' | 'siguiente' | 'ultimo') {
    if (!tabla || !clave) throw new Fallo('Este formulario no tiene registros que recorrer.')
    await descartar()
    const desde = a === 'primero' || a === 'ultimo' || !original ? null : original[clave]
    const fila = await datos.vecino(tabla.nombre, desde, desde === null ? a !== 'ultimo' && a !== 'anterior' : a === 'siguiente')
    if (!fila) throw new Fallo(desde === null ? 'Todavía no hay registros.' : 'No hay más registros.')
    original = fila
    valores = { ...fila }
    errores = {}
    tocados.clear()
    marcar(false)
  }

  // ---- Lo que las acciones leen y escriben ----

  // ---- Registros que se ven en cada control ----

  /** Condiciones ya compuestas. `null`: no hay nada que enseñar todavía. */
  function filtroDe(c: Control): Filtro | null | undefined {
    const condiciones: NonNullable<Filtro['condiciones']> = []
    if (c.enlace) {
      const suya = original && clave ? original[clave] : null
      if (suya === null) return null
      condiciones.push({ campo: c.enlace, operador: 'igual', valor: String(suya) })
    }
    for (const k of c.filtro?.lista ?? []) {
      const valor = String(valorDeTexto(k.valor, (n) => leer(n, {})) ?? '')
      // Un filtro que se deja en blanco no filtra.
      if (k.valor && !valor) continue
      condiciones.push({ campo: k.control, operador: k.operador, valor: ['hoy', 'ahora'].includes(valor.toLowerCase()) ? ahora().fecha : valor })
    }
    return condiciones.length ? { condiciones, alguna: !c.enlace && c.filtro?.unir === 'alguna' } : undefined
  }
  const CON_FILTRO: Control['tipo'][] = ['rejilla', 'arbol', 'vista_lista']
  const filtros = $derived(Object.fromEntries(vivos.filter((c) => CON_FILTRO.includes(c.tipo)).map((c) => [c.id, filtroDe(c)])))
  let vueltas = $state(0)
  for (const id of Object.keys(detalles)) {
    // Como texto: escribir en el formulario no debe volver a leer las filas si el filtro es el mismo.
    const pedido = $derived(JSON.stringify(filtros[id] === undefined ? {} : filtros[id]))
    $effect(() => {
      void refresco
      void vueltas
      void tablas
      const p = pedido
      untrack(() => {
        const d = detalles[id]
        // Lo que está a medias no se pierde porque otra ventana guarde algo.
        if (d.pendiente && p === d.pedido) return
        d.pedido = p
        d.cargar(JSON.parse(p))
      })
    })
  }
  const releer = { t: undefined as ReturnType<typeof setTimeout> | undefined }
  function rebuscar() {
    clearTimeout(releer.t)
    releer.t = setTimeout(() => vueltas++, 200)
  }
  function elegirFila(c: Control, fila: Fila) {
    elegidas[c.id] = fila
    evento('elegirFila', c.elegirFila, `elegir-${c.id}`, c, c.tabla ? { filas: { [c.tabla]: fila } } : {})
  }

  // Los campos calculados siguen a los datos de los que dependen.
  $effect(() => {
    for (const c of vivos) {
      if (!c.calculo) continue
      let v: Valor = null
      try {
        const l = (n: string) => leer(n, {})
        v = esFormula(c.calculo) ? evaluar(c.calculo, l) : componer(c.calculo, l)
      } catch (e) {
        if (!(e instanceof Fallo)) throw e
      }
      const calculado = v === null || v === '' || typeof v === 'boolean' ? null : leerNumero(String(v))
      if (calculado !== null && c.decimales !== undefined) v = fijo(calculado, c.decimales)
      untrack(() => {
        if (!CATALOGO[c.tipo].dato) {
          const texto = mostrar(v, typeof v === 'string' && /^-?\d+\.\d+$/.test(v) ? 'decimal' : typeof v === 'boolean' ? 'booleano' : undefined)
          if (c.texto !== texto) cambios[c.id] = { ...cambios[c.id], texto }
          return
        }
        const hay = valorDe(c)
        const iguales = String(hay ?? '') === String(v ?? '') || (hay !== null && v !== null && hay !== '' && v !== '' && mismoNumero(hay, v))
        if (iguales) return
        if (c.campo) valores[c.campo] = v
        else locales[c.id] = v
        evento('cambio', c.cambio, `cambio-${c.id}`, c)
      })
    }
  })

  const lectura = (valor: Valor, tipo?: Columna['tipo']): Lectura => ({ valor, visible: mostrar(valor, tipo) })
  const DE_FECHA: Partial<Record<Control['tipo'], Columna['tipo']>> = { fecha: 'fecha', calendario: 'fecha', fecha_hora: 'fecha_hora', casilla: 'booleano', interruptor: 'booleano' }
  function deControl(c: Control): Lectura {
    if (CATALOGO[c.tipo].dato) return lectura(valorDe(c), tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo ?? DE_FECHA[c.tipo])
    if (c.tipo === 'pestanas') return lectura(String(pagina(c.id) + 1))
    // Una tabla vale por el registro elegido.
    if (c.tabla && CON_FILTRO.includes(c.tipo)) {
      const t = tablas.find((t) => t.nombre === c.tabla)
      const k = claveDe(t)?.nombre
      const fila = detalles[c.id] ? detalles[c.id].actual?.valores : elegidas[c.id]
      return lectura((k && fila?.[k]) ?? null)
    }
    return lectura(c.texto ?? '')
  }
  function leer(nombre: string, ambito: Ambito): Lectura | undefined {
    const [t, campo] = nombre.split('.')
    if (campo) {
      const c = vivos.find((c) => c.nombre.toLowerCase() === t.toLowerCase() && c.tabla)
      if (c) {
        const d = detalles[c.id]
        const tipo = tablas.find((o) => o.nombre === c.tabla)?.columnas.find((k) => k.nombre === campo)?.tipo
        const fila = d ? d.actual && d.completa(d.actual) : elegidas[c.id]
        const lista = d?.columna(campo)
        return tipo || lista ? { ...lectura(fila?.[campo] ?? null, tipo), lista } : undefined
      }
      const fila = ambito.filas?.[t]
      const col = tablas.find((o) => o.nombre === t)?.columnas.find((k) => k.nombre === campo)
      return fila && col ? lectura(fila[campo] ?? null, col.tipo) : undefined
    }
    if (nombre.startsWith('$')) return nombre.slice(1) in globales ? lectura(globales[nombre.slice(1)]) : undefined
    const recibido = Object.entries(ambito.parametros ?? {}).find(([k]) => k.toLowerCase() === nombre.toLowerCase())
    if (recibido) return recibido[1]
    const { fecha, hora, segundos } = ahora()
    switch (nombre) {
      case 'hora': return lectura(`${hora}:${segundos}`)
      case 'fecha': return lectura(fecha, 'fecha')
      case 'error': return lectura(ambito.error ?? '')
      case 'vuelta': return lectura(String(ambito.vuelta ?? 0))
      case 'afectados': return lectura(String(ambito.afectados ?? 0))
      case 'tecla': return lectura(ambito.tecla ?? '')
      case 'soltado': return ambito.soltado ?? lectura(null)
      case 'usuario': return lectura(usuario?.usuario ?? '')
      case 'nombre_usuario': return lectura(usuario?.nombre || usuario?.usuario || '')
      case 'rol': return lectura(usuario?.rol ?? '')
      case 'registro_nuevo': return lectura(!original, 'booleano')
      case 'hay_cambios': return lectura(editado, 'booleano')
    }
    const c = vivos.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase())
    if (c) return deControl(c)
    return nombre in variables ? lectura(variables[nombre]) : undefined
  }

  /** Controles que guardan el dato en sí; los demás enseñan un texto. */
  const EXACTOS: Control['tipo'][] = ['numero', 'casilla', 'interruptor', 'fecha', 'hora', 'fecha_hora', 'calendario', 'deslizador', 'progreso', 'color', 'lista', 'lista_visible', 'opciones', 'combo', 'casillas', 'arbol', 'archivo', 'texto_rico']
  function poner(dato: string, l: Lectura) {
    if (dato.startsWith('@$')) return void ponerGlobal(dato.slice(2), l.valor)
    if (dato.startsWith('@')) return void (variables[dato.slice(1)] = l.valor)
    const c = vivo(dato)
    if (!c) throw new Fallo('Una acción usa un control que ya no existe.')
    const texto = EXACTOS.includes(c.tipo) ? (l.valor === null ? '' : String(l.valor)) : l.visible
    if (CATALOGO[c.tipo].dato) cambiar(c, convertir(c, c.tipo === 'numero' ? texto.replace(',', '.') : texto))
    else if (c.tipo === 'pestanas') paginas[c.id] = Math.min((c.paginas?.length ?? 1) - 1, Math.max(0, (Math.round(Number(l.valor)) || 1) - 1))
    else cambios[c.id] = { ...cambios[c.id], texto }
  }

  const entorno: Entorno = {
    leer, poner,
    vive: () => abierto,
    valor(dato, ambito) {
      if (dato.startsWith('@')) return leer(dato.slice(1), ambito)?.valor ?? null
      const c = vivo(dato)
      return c ? deControl(c).valor : null
    },
    motivo: (id) => {
      const c = vivo(id)
      return c ? motivo(c) : null
    },
    async filas(t, condiciones, alguna, ambito, limite) {
      // Se leen todas antes de empezar: lo que se haga con una no cambia cuáles son las demás.
      const lista = condiciones.map((k) => ({ campo: k.control, operador: k.operador, valor: ['hoy', 'ahora'].includes(k.valor.toLowerCase()) ? ahora().fecha : k.valor }))
      const d = ambito.lote?.datos ?? datos
      const filtro: Filtro = { condiciones: lista, alguna, bloquear: !!ambito.lote }
      return limite ? (await d.listar(t, { ...filtro, limite })).filas : d.todas(t, filtro)
    },
    datos(ambito) {
      const d: Datos = ambito.lote?.datos ?? datos
      const listo = <T,>(p: Promise<T>) => p.then((v) => {
        if (ambito.lote) ambito.lote.alConfirmar(alCambiarDatos)
        else alCambiarDatos()
        return v
      })
      return {
        calcular: d.calcular,
        insertar: (t, v) => listo(d.insertar(t, v)),
        actualizar: (t, k, v) => listo(d.actualizar(t, k, v)),
        eliminar: (t, k) => listo(d.eliminar(t, k)),
      }
    },
    enLote: (ambito, hacer) => Lote.hacer(ambito.lote, (lote) => hacer({ ...ambito, lote })),
    clave(t) {
      const k = claveDe(tablas.find((o) => o.nombre === t))
      if (!k) throw new Fallo(`La tabla «${t}» no existe o no tiene un campo clave.`)
      return k.nombre
    },
    paraCampo(t, campo, l) {
      const col = tablas.find((o) => o.nombre === t)?.columnas.find((k) => k.nombre === campo)
      if (!col) throw new Fallo(`La tabla «${t}» no tiene el campo «${campo}».`)
      const v = l.valor
      if (v === null || v === '') return null
      if (col.tipo === 'booleano') return typeof v === 'boolean' ? v : ['true', 'sí', 'si', '1'].includes(String(v).trim().toLowerCase())
      if (col.tipo === 'entero' || col.tipo === 'decimal') return String(v).trim().replace(',', '.')
      if (['hoy', 'ahora'].includes(String(v).toLowerCase()) && col.tipo.startsWith('fecha')) return col.tipo === 'fecha' ? ahora().fecha : `${ahora().fecha}T${ahora().hora}`
      if (col.tipo === 'fecha') return String(v).slice(0, 10)
      return typeof v === 'boolean' ? l.visible : String(v)
    },
    procedimiento: (id) => procedimientos.find((p) => p.id === id),
    async codigo(modulo, rutina, datos, ambito) {
      if (!codigo || !abierta) throw new Fallo(`No existe «${modulo}.${rutina}».`)
      const r = await codigo.llamar(abierta, modulo, rutina, datos.map(deBloque), ambito.lote)
      return deCodigo(r)
    },
    get antes() {
      if (!depurar) return undefined
      return (a: Accion, ambito: Ambito) => depurar!.accion(a, ambito.llamadas?.at(-1) ?? f.titulo, (codigo?.fondo ?? 0) + (ambito.llamadas?.length ?? 0), () => aLaVistaDe(ambito), (n) => leer(n, ambito))
    },
    preguntar: async (p) => (await dialogo({ titulo: p.titulo || f.titulo, texto: p.texto, clase: p.clase ?? 'pregunta', aceptar: p.si, cancelar: p.no })) !== null,
    pedir: (p) => dialogo({ titulo: p.titulo || f.titulo, texto: p.texto, aceptar: 'Aceptar', cancelar: 'Cancelar', entrada: { tipo: p.entrada, opciones: p.opciones, inicial: p.inicial, obligatorio: p.obligatorio } }),
    async hacer(a, ambito) {
      if ('control' in a) {
        const c = vivo(a.control)
        if (!c) throw new Fallo('Una acción usa un control que ya no existe.')
        if (a.tipo === 'enfocar') await enfocar(c)
        else if (a.tipo === 'marcar_error') errores[c.id] = a.texto || 'El valor no es válido.'
        else if (a.tipo === 'mostrar' || a.tipo === 'ocultar') cambios[c.id] = { ...cambios[c.id], visible: a.tipo === 'mostrar' }
        else cambios[c.id] = { ...cambios[c.id], activo: a.tipo === 'activar' }
        return
      }
      switch (a.tipo) {
        case 'guardar': return guardar(a.callado, ambito)
        case 'eliminar': return eliminar(a.callado, ambito)
        case 'nuevo': await descartar(); return limpiar()
        case 'primero': case 'anterior': case 'siguiente': case 'ultimo': return navegar(a.tipo)
        case 'validar': return validar()
        case 'cerrar':
          if (!(await cerrarse())) return
          await codigo?.compartir()
          return alCerrar()
        case 'salir': return invoke('app_salir')
        case 'refrescar': return alCambiarDatos()
        case 'abrir': {
          const datos = a.datos?.length ? Object.fromEntries(a.datos.map((d) => [d.nombre, d.valor])) : undefined
          return alAbrir(a.formulario, a.clave !== undefined ? await buscarRegistro(a.formulario, a.clave) : null, datos)
        }
        case 'usuarios': case 'cambiar_clave': case 'cerrar_sesion': return alAdministrar(a.tipo)
        case 'respaldar': {
          const hoy = ahora()
          const ruta = await invoke<string | null>('respaldo_crear', { nombre: `Copia ${hoy.fecha} ${hoy.hora.replace(':', '-')}` })
          if (!ruta) throw new Corte('detener')
          return notar(`Copia guardada en ${ruta}`)
        }
        case 'restaurar': {
          const ruta = await invoke<string | null>('respaldo_elegir')
          if (!ruta || !(await preguntar('Restaurar la copia', 'Todos los datos actuales se cambiarán por los de la copia. Esto no se puede deshacer.', 'Restaurar', true))) throw new Corte('detener')
          const r = await invoke<{ registros: number }>('respaldo_restaurar', { ruta })
          limpiar()
          alCambiarDatos()
          return notar(`Copia restaurada: ${r.registros} registros`)
        }
        case 'informe': return invoke('ventana_informe', { informe: a.informe, condiciones: a.filtro, modo: a.modo })
        case 'mensaje': await avisar(a.titulo || f.titulo, a.texto, a.clase); return
        case 'notificar': return notar(a.texto, a.clase)
        // Si el escritorio no admite notificaciones, el aviso no se pierde.
        case 'notificar_sistema': return invoke<void>('app_notificar', { titulo: a.titulo, texto: a.texto }).catch(() => notar(a.titulo ? `${a.titulo}: ${a.texto}` : a.texto, 'informacion'))
      }
    },
  }

  function mismoNumero(a: Valor, b: Valor) {
    const [x, y] = [leerNumero(String(a)), leerNumero(String(b))]
    return x !== null && y !== null && comparar(x, y) === 0
  }
  /** Un dato del código, para un bloque. */
  function deCodigo(d: DatoCodigo): Lectura {
    const v = simple(d)
    return lectura(v, typeof v === 'boolean' ? 'booleano' : d instanceof Decimal || (typeof v === 'number' && !Number.isInteger(v)) ? 'decimal' : typeof v === 'string' && leerFecha(v) && /^\d{4}-/.test(v) ? (v.length > 10 ? 'fecha_hora' : 'fecha') : undefined)
  }
  /** Lo que el código puede hacer con este formulario. */
  const puente: Puente = {
    get formulario() { return f },
    tablas: () => tablas,
    control: (id) => vivo(id)!,
    cambiar: (id, que) => void (cambios[id] = { ...cambios[id], ...que }),
    valor: (id) => valorDe(vivo(id)!),
    poner(id, v) {
      const c = vivo(id)!
      // Poner lo mismo no es un cambio: así, un Change que corrige lo escrito no se llama sin fin.
      if (String(valorDe(c) ?? '') !== String(v ?? '')) cambiar(c, v)
    },
    enfocar: (id) => enfocar(vivo(id)!),
    error(id, motivo) {
      if (motivo === null) delete errores[id]
      else if (motivo !== undefined) errores[id] = motivo
      return errores[id] ?? ''
    },
    valido: (id) => motivo(vivo(id)!) === null,
    dato(id, campo) {
      const t = tablas.find((t) => t.nombre === vivo(id)!.tabla)
      const k = t?.columnas.find((k) => k.nombre.toLowerCase() === campo.toLowerCase())
      const d = detalles[id]
      const n = k?.nombre ?? campo
      const fila = d ? d.actual && d.completa(d.actual) : elegidas[id]
      if (!k && !d?.columna(n)) throw new Fallo(`«${vivo(id)!.nombre}» no tiene el campo «${campo}».`)
      return k ? deBase(fila?.[n], k.tipo) : deBloque(fila?.[n] ?? null)
    },
    columna(id, campo) {
      const k = tablas.find((t) => t.nombre === vivo(id)!.tabla)?.columnas.find((k) => k.nombre.toLowerCase() === campo.toLowerCase())
      return detalles[id]?.columna(k?.nombre ?? campo)?.map((v) => (k ? deBase(v, k.tipo) : deBloque(v))) ?? null
    },
    variable(n, v) {
      const suya = Object.keys(variables).find((k) => k.toLowerCase() === n.toLowerCase()) ?? n
      if (v !== undefined) variables[suya] = v
      return deBloque(variables[suya] ?? null)
    },
    accion: (a) => sinCorte(() => entorno.hacer(a, { lote: codigo!.base.lote })),
    pagina(id, n) {
      if (n === undefined) return pagina(id)
      const c = vivo(id)!
      if (!Number.isInteger(n) || n < 0 || n >= (c.paginas?.length ?? 1)) throw new Fallo(`«${c.nombre}» no tiene la pestaña ${n}: la primera es la 0.`)
      return (paginas[id] = n)
    },
    elegido: (id) => $state.snapshot(detalles[id] ? (detalles[id].actual?.original ?? null) : (elegidas[id] ?? null)) as Fila | null,
    filas: (id) => detalles[id]?.filas.map((d) => $state.snapshot(d.valores) as Fila) ?? null,
    releer: () => void vueltas++,
    campo: (n) => tabla?.columnas.find((k) => k.nombre.toLowerCase() === n.toLowerCase()),
    registro: () => valores,
    ponerCampo(n, v) {
      const c = vivos.find((c) => c.campo === n && CATALOGO[c.tipo].dato)
      if (c) return puente.poner(c.id, v)
      valores[n] = v
      marcar(true)
    },
    estado: () => ({ nuevo: !original, cambios: editado }),
    titulo(t) {
      if (t === undefined || t === titulo) return titulo
      titulo = t
      return Promise.resolve(alTitular?.(t)).then(() => t)
    },
    async procedimiento(p, datos) {
      const parametros = Object.fromEntries(p.parametros.map((n, i) => [n, deCodigo(datos[i] ?? null)]))
      return sinCorte(async () => {
        try {
          await ejecutar(p.acciones, entorno, { lote: codigo!.base.lote, llamadas: [p.nombre], parametros })
        } catch (e) {
          if (e instanceof Corte && e.que === 'devolver') return e.valor.valor
          throw e
        }
        return null
      })
    },
    hacer: (que, callado) => sinCorte(() => entorno.hacer({ tipo: que, callado } as Accion, { lote: codigo!.base.lote })),
  }
  /** «Terminar aquí» en un bloque, o una pregunta que se cancela, terminan también el código que lo pidió. */
  async function sinCorte<T>(hacer: () => Promise<T>): Promise<T> {
    try {
      return await hacer()
    } catch (e) {
      throw e instanceof Corte ? new Detenido() : e
    }
  }
  /** El código de un evento. Da `false` si es una función que devuelve False. */
  async function conCodigo(ev: Evento, datos: DatoCodigo[] = [], ambito: Ambito = {}, c?: Control, e?: ElementoMenu): Promise<boolean> {
    if (!atiende(ev, c, e)) return true
    return codigo!.evento(abierta!, rutinaDe(ev, c, e), datos, ambito.lote)
  }

  /** Un error que ninguna acción «Intentar» atendió: lo que diga el formulario o, si no dice nada, un aviso. */
  async function atender(e: unknown, ambito: Ambito = {}) {
    const error = mensajeError(e)
    if (e instanceof FalloCodigo && depurar) anotar(`${e.lugar.unidad}.${e.lugar.rutina}, línea ${e.lugar.linea}: ${error}`, 'error', f.titulo)
    else if (depurar) anotar(error, 'error', f.titulo)
    const suyo = atiende('alError')
    if ((!f.alError?.length && !suyo) || !abierto) return notar(error, 'error')
    try {
      await ejecutar(f.alError ?? [], entorno, { ...ambito, lote: undefined, error })
      if (suyo) await conCodigo('alError', [error])
    } catch (otro) {
      if (!termina(otro)) notar(mensajeError(otro), 'error')
    }
  }

  const termina = (e: unknown) => e instanceof Corte || e instanceof Detenido
  /** Un evento: primero sus bloques y después su código. */
  function evento(ev: Evento, acciones: Accion[] | undefined, origen: string, c?: Control, ambito: Ambito = {}, datos: DatoCodigo[] = [], e?: ElementoMenu) {
    return hacer(acciones, origen, ambito, atiende(ev, c, e) ? () => conCodigo(ev, datos, ambito, c, e) : undefined)
  }
  /** Cada origen espera a terminar antes de repetirse. */
  async function hacer(acciones: Accion[] | undefined, origen: string, ambito: Ambito = {}, luego?: () => Promise<unknown>) {
    if ((!acciones?.length && !luego) || ocupados.has(origen)) return
    ocupados.add(origen)
    try {
      await ejecutar(acciones ?? [], entorno, ambito)
      await luego?.()
    } catch (e) {
      if (!termina(e)) await atender(e, ambito)
    } finally {
      ocupados.delete(origen)
    }
  }

  /** Lo que el formulario hace antes de cerrarse. «Terminar aquí» lo deja abierto. */
  let cerrando = false
  export async function cerrarse(): Promise<boolean> {
    if ((!f.alCerrarse?.length && !atiende('alCerrarse')) || cerrando) return true
    cerrando = true
    try {
      await ejecutar(f.alCerrarse ?? [], entorno)
      return await conCodigo('alCerrarse')
    } catch (e) {
      if (e instanceof Corte) return e.que !== 'detener'
      if (e instanceof Detenido) return false
      // Un fallo no debe dejar a nadie encerrado en la ventana.
      await atender(e)
    } finally {
      cerrando = false
    }
    return true
  }
  /** Datos que enseña el depurador. */
  function aLaVistaDe(ambito: Ambito) {
    const r: { nombre: string; valor: string }[] = []
    const poner = (nombre: string, l: Lectura | undefined) => r.push({ nombre, valor: l?.visible || (l?.valor === null || !l ? '(vacío)' : String(l.valor)) })
    for (const [k, l] of Object.entries(ambito.parametros ?? {})) poner(k, l)
    for (const k of Object.keys(variables)) poner(k, lectura(variables[k]))
    for (const k of Object.keys(globales)) poner(`$${k}`, lectura(globales[k]))
    if (ambito.vuelta) poner('vuelta', lectura(String(ambito.vuelta)))
    if (ambito.error) poner('error', lectura(ambito.error))
    for (const [t, fila] of Object.entries(ambito.filas ?? {})) for (const k of Object.keys(fila)) poner(`${t}.${k}`, leer(`${t}.${k}`, ambito))
    for (const c of vivos) if (CATALOGO[c.tipo].dato && c.formato !== 'contrasena') poner(c.nombre, deControl(c))
    return r
  }

  // ---- Teclas, ratón y arrastre ----

  const TECLAS: Record<string, string> = { Enter: 'Intro', Escape: 'Esc', ' ': 'Espacio', Delete: 'Supr', Tab: 'Tab', Backspace: 'Retroceso', ArrowUp: 'Arriba', ArrowDown: 'Abajo', ArrowLeft: 'Izquierda', ArrowRight: 'Derecha', Home: 'Inicio', End: 'Fin', PageUp: 'RePág', PageDown: 'AvPág' }
  function alTeclear(e: KeyboardEvent, id: string) {
    const c = vivo(id)
    if (!c?.activo || (!c.tecla?.length && !atiende('tecla', c)) || ['Control', 'Shift', 'Alt', 'Meta', 'Dead'].includes(e.key) || e.isComposing) return
    const nombre = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && e.key.length > 1 && 'Mayús', TECLAS[e.key] ?? e.key].filter(Boolean).join('+')
    // Primero llega la letra a la caja: la acción ya lee lo escrito.
    setTimeout(() => evento('tecla', vivo(id)?.tecla, `tecla-${id}`, c, { tecla: nombre }, [nombre]), 0)
  }
  const movido: Record<string, number> = {}
  function alMover(c: Control) {
    if ((!c.ratonMover?.length && !atiende('ratonMover', c)) || performance.now() - (movido[c.id] ?? -1e9) < 100) return
    movido[c.id] = performance.now()
    evento('ratonMover', c.ratonMover, `mover-${c.id}`, c)
  }
  const recibe = (c: Control | undefined) => !!c && (!!c.alSoltar?.length || atiende('alSoltar', c))
  let arrastre = $state<{ texto: string; x: number; y: number; sobre: string } | null>(null)
  function tomar(e: PointerEvent, c: Control) {
    if (!c.arrastrable || !c.activo || e.button !== 0) return
    const desde = { x: e.clientX, y: e.clientY }
    const destino = (m: PointerEvent) => {
      let n = document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>('[data-control]')
      while (n && (n.dataset.control === c.id || !recibe(vivo(n.dataset.control)))) n = n.parentElement?.closest<HTMLElement>('[data-control]')
      return n && contenedor.contains(n) ? n.dataset.control! : ''
    }
    const mover = (m: PointerEvent) => {
      if (!arrastre && Math.hypot(m.clientX - desde.x, m.clientY - desde.y) < 6) return
      m.preventDefault()
      getSelection()?.removeAllRanges()
      const l = deControl(vivo(c.id)!)
      arrastre = { texto: l.visible || c.nombre, x: m.clientX, y: m.clientY, sobre: destino(m) }
    }
    const fin = (m: PointerEvent) => {
      quitar()
      if (!arrastre) return
      const a = vivo(destino(m))
      arrastre = null
      if (m.type !== 'pointerup' || !a) return
      const fila = detalles[c.id]?.actual?.valores ?? elegidas[c.id]
      const soltado = deControl(vivo(c.id)!)
      evento('alSoltar', a.alSoltar, `soltar-${a.id}`, a, { soltado, filas: fila && c.tabla ? { [c.tabla]: fila } : undefined }, [deBloque(soltado.valor)])
    }
    const quitar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', fin)
      window.removeEventListener('pointercancel', fin)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', fin)
    window.addEventListener('pointercancel', fin)
  }

  // ---- Entrar y salir de un control ----

  let pulsando = false
  /** Si se sale pulsando en otro sitio, primero se atiende esa pulsación: puede ser la que cierra. */
  const suelto = () => new Promise<void>((ok) => {
    if (!pulsando) return void setTimeout(ok, 0)
    window.addEventListener('pointerup', () => setTimeout(ok, 30), { once: true })
  })
  const fuera = (e: FocusEvent) => !(e.currentTarget as Element).contains(e.relatedTarget as Node | null)
  function entrar(e: FocusEvent, c: Control) {
    if (fuera(e)) evento('entrar', c.entrar, `entrar-${c.id}`, c)
  }
  async function salir(e: FocusEvent, id: string) {
    // Al cambiar de ventana no se sale del control.
    if (!fuera(e) || !document.hasFocus()) return
    await suelto()
    // Lo que se escribió cambia por su cuenta antes de comprobarlo.
    await tick()
    const c = vivo(id)
    if (!abierto || !c) return
    if (CATALOGO[c.tipo].dato) {
      const malo = motivo(c)
      const vacio = probar('vacio', valorDe(c), null)
      if (tocados.has(id)) {
        if (malo) errores[id] = malo
        else delete errores[id]
      }
      await hacer(vacio ? c.siVacio : malo ? c.siInvalido : c.siValido, `estado-${id}`)
    }
    await evento('salir', c.salir, `salir-${id}`, c)
  }

  // Como texto, para no reiniciar los relojes cuando cambia otra cosa.
  const relojes = $derived(vivos.filter((c) => c.tipo === 'temporizador' && c.activo).map((c) => `${c.id}|${c.intervalo ?? 1000}`).join())
  $effect(() => {
    const puestos = relojes.split(',').filter(Boolean).map((r) => {
      const [id, cada] = r.split('|')
      return setInterval(() => untrack(() => evento('clic', vivo(id)?.clic, id, vivo(id))), Math.max(10, Number(cada)))
    })
    return () => puestos.forEach(clearInterval)
  })
  onMount(() => {
    empezar()
    return () => {
      abierto = false
      clearTimeout(releer.t)
      Object.values(esperas).forEach(clearTimeout)
    }
  })
  async function empezar() {
    try {
      abierta = await codigo?.abrir(unidadesDelFormulario(codigo.a.proyecto, f), puente)
    } catch (e) {
      await atender(e)
    }
    for (const [nombre, v] of Object.entries(inicio ?? {})) {
      const c = f.controles.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase())
      if (!c) {
        variables[nombre] = v
        if (abierta) codigo!.dar(abierta, nombre, v)
      }
      else if (CATALOGO[c.tipo].dato) {
        if (c.campo) valores[c.campo] = convertir(c, v)
        else locales[c.id] = convertir(c, v)
      } else cambios[c.id] = { ...cambios[c.id], texto: v }
    }
    evento('alAbrirse', f.alAbrirse, 'abrir')
  }

  function tecla(e: KeyboardEvent) {
    if (!dentro && document.querySelector('.fondo-dialogo')) return
    for (const c of vivos) {
      if (!c.elementos || !c.activo || (c.tipo !== 'menu_contextual' && !c.visible)) continue
      const o = todosLosElementos(c.elementos).find((o) => o.activo && o.atajo && esAtajo(o.atajo, e))
      if (!o) continue
      e.preventDefault()
      e.stopPropagation()
      return void elegir(o, c)
    }
  }
  function menu(e: MouseEvent, id: string | undefined) {
    const c = vivo(id)
    if (!c?.activo || !c.elementos?.length) return
    e.preventDefault()
    e.stopPropagation()
    contextual = { control: c, x: e.clientX, y: e.clientY }
  }
  function elegir(o: unknown, c?: Control) {
    const e = o as ElementoMenu
    // Al desactivar un menú entero, sus elementos son copias: se busca por su identidad.
    c ??= vivos.find((c) => todosLosElementos(c.elementos).some((k) => k.id === e.id))
    return evento('clic', e.acciones, e.id, c, {}, [], e)
  }
</script>

<svelte:window onkeydown={dentro ? undefined : tecla} onpointerdowncapture={() => (pulsando = true)} onpointerupcapture={() => (pulsando = false)} onpointercancelcapture={() => (pulsando = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="vivo" onkeydown={dentro ? tecla : undefined} bind:this={contenedor} style:--fondo-formulario={f.colorFondo}>
  {#if barra('menu')}{const c = $derived(barra('menu')!)}<div class="menu"><BarraMenu opciones={poder(c.elementos ?? [], c.activo)} alElegir={(o) => elegir(o)} /></div>{/if}
  {#if barra('barra_herramientas')}{const c = $derived(barra('barra_herramientas')!)}<BarraHerramientas elementos={poder(c.elementos ?? [], c.activo)} alElegir={(o) => elegir(o)} />{/if}
  <div class="desplaza">
    <div class="lienzo" style="min-width:{f.ancho}px;min-height:{f.alto}px" data-tauri-drag-region={ventanaDe(f).borde === 'sin_borde' && !dentro ? '' : undefined}
      oncontextmenu={(e) => menu(e, f.menu)}>
      {#each vivos as c (c.id)}
        {#if !CATALOGO[c.tipo].bandeja && seVe(f, c, pagina, (k) => vivo(k.id)!.visible)}
          <div class={['control', { sobre: arrastre?.sobre === c.id }]} data-control={c.id} data-nombre={c.nombre} style={posicion(c, base)} title={c.sugerencia} style:cursor={c.cursor}
            oncontextmenu={(e) => menu(e, c.menu)} ondblclick={() => evento('dobleClic', c.dobleClic, `doble-${c.id}`, c)}
            onkeydowncapture={(e) => alTeclear(e, c.id)} onpointerdown={(e) => tomar(e, c)}
            onpointerenter={() => evento('ratonEntrar', c.ratonEntrar, `raton-${c.id}`, c)} onpointerleave={() => evento('ratonSalir', c.ratonSalir, `raton-fuera-${c.id}`, c)} onpointermove={() => alMover(c)}
            onfocusin={(e) => entrar(e, c)} onfocusout={(e) => salir(e, c.id)}>
            <ControlVista
              control={c} {tablas} refresco={refresco + vueltas}
              valor={valorDe(c)}
              decimal={tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo !== 'entero'}
              invalido={!!errores[c.id]}
              pagina={pagina(c.id)}
              alPagina={(n) => (paginas[c.id] = n)}
              alCambiar={(v) => cambiar(c, v)}
              filtro={filtros[c.id]} detalle={detalles[c.id]} {puede}
              alElegir={(fila) => elegirFila(c, fila)}
              alEditarDetalle={() => { if (c.enlace) marcar(true); evento('cambio', c.cambio, `cambio-${c.id}`, c) }}
              alGuardarDetalle={alCambiarDatos} alBuscarDetalle={rebuscar}
              preguntarBorrar={() => preguntar('Eliminar registro', 'El registro se borrará de forma definitiva.', 'Eliminar', true)}
              division={divisiones[c.id]} alDividir={(n) => (divisiones[c.id] = n)}
              direccion={c.tipo === 'web' && c.direccion ? componer(c.direccion, (n) => leer(n, {})) : undefined}
              alPulsar={() => c.activo && evento('clic', c.clic, c.id, c)}
              alNavegar={(a) => hacer([a], c.id)}
              alAbrir={c.alAbrir ? (fila) => alAbrir(c.alAbrir!, fila) : undefined}
            />
            {#if errores[c.id]}<span class="motivo" role="alert">{errores[c.id]}</span>{/if}
          </div>
        {/if}
      {/each}
    </div>
  </div>
  {#if barra('barra_estado')}{const c = $derived(barra('barra_estado')!)}<div class="estado" data-nombre={c.nombre}>{c.texto}</div>{/if}
</div>
{#if arrastre}<div class={['arrastrado', { vale: arrastre.sobre }]} style="left:{arrastre.x + 12}px;top:{arrastre.y + 12}px">{arrastre.texto}</div>{/if}
{#if contextual}
  <MenuContextual opciones={contextual.control.elementos!} x={contextual.x} y={contextual.y} alElegir={(o) => elegir(o)} alCerrar={() => (contextual = null)} />
{/if}

<style>
  .vivo { display: flex; flex-direction: column; height: 100%; background: var(--fondo-formulario, var(--fondo)); }
  .menu { flex: none; }
  .vivo > :global(.herramientas) { flex: none; }
  .desplaza { flex: 1; min-height: 0; overflow: auto; }
  .lienzo { position: relative; width: 100%; height: 100%; }
  .control { position: absolute; }
  .control.sobre { outline: 2px solid var(--acento); outline-offset: 1px; }
  .arrastrado { position: fixed; z-index: 90; max-width: 260px; padding: 4px 10px; overflow: hidden; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); box-shadow: 0 4px 14px rgb(0 0 0 / 0.25); opacity: 0.75; pointer-events: none; text-overflow: ellipsis; white-space: nowrap; }
  .arrastrado.vale { border-color: var(--acento); opacity: 1; }
  .motivo {
    display: none; position: absolute; top: calc(100% + 3px); left: 0; z-index: 20; width: max-content; max-width: max(100%, 240px); padding: 3px 8px;
    border-radius: 4px; background: var(--error); color: var(--superficie); font-size: 12.5px; pointer-events: none;
  }
  /* Solo el que enseña un motivo: un contenedor levantado taparía lo que lleva dentro. */
  .control:has(> .motivo):is(:focus-within, :hover) { z-index: 20; }
  .control:is(:focus-within, :hover) > .motivo { display: block; }
  .estado { flex: none; height: 26px; padding: 3px 10px; overflow: hidden; border-top: 1px solid var(--linea); background: var(--superficie); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
</style>
