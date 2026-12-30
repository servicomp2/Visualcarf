<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { onMount, tick, untrack } from 'svelte'
  import { claveDe, datos, mensajeError, mostrar } from '../nucleo/api'
  import { Corte, ejecutar, Fallo, fechaDeHoy, probar, todosLosElementos, valorDeTexto, type Ambito, type Entorno, type Lectura } from '../nucleo/acciones'
  import { avisar, dialogo, notar, preguntar } from '../nucleo/avisos.svelte'
  import BarraHerramientas from '../nucleo/BarraHerramientas.svelte'
  import BarraMenu from '../nucleo/BarraMenu.svelte'
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { esAtajo, fallo } from '../nucleo/formato'
  import { posicion } from '../nucleo/geometria'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { CATALOGO, seVe, ventanaDe, type Accion, type Columna, type Control, type ElementoMenu, type Fila, type Formulario, type Regla, type Tabla, type Valor } from '../nucleo/modelo'

  interface Props {
    formulario: Formulario
    tablas: Tabla[]
    /** Registro que se edita; sin él, se crea uno nuevo. */
    registro?: Fila | null
    refresco: number
    /** Va en un diálogo y no en su propia ventana. */
    dentro?: boolean
    alAbrir: (formulario: string, registro: Fila | null) => void
    alCerrar: () => void
    alCambiarDatos: () => void
    alEditar?: (hayCambios: boolean) => void
  }
  let { formulario: f, tablas, registro = null, refresco, dentro = false, alAbrir, alCerrar, alCambiarDatos, alEditar }: Props = $props()

  const tabla = $derived(tablas.find((t) => t.nombre === f.tabla))
  const clave = $derived(claveDe(tabla)?.nombre)
  let original = $state.raw<Fila | null>(untrack(() => registro))
  let valores = $state<Fila>(untrack(() => ({ ...(registro ?? vacio()) })))
  /** Valor de los controles que no guardan en la tabla. */
  let locales = $state<Record<string, Valor>>(untrack(() => Object.fromEntries(f.controles.filter((c) => CATALOGO[c.tipo].dato && !c.campo).map((c) => [c.id, inicialDe(c)]))))
  /** Lo que las acciones han cambiado de cada control. */
  let cambios = $state<Record<string, Partial<Pick<Control, 'visible' | 'activo' | 'texto'>>>>({})
  let paginas = $state<Record<string, number>>({})
  /** Lo que le falta al dato de cada control para poder guardarlo. */
  let errores = $state<Record<string, string>>({})
  /** Valor de las variables que crean las acciones. */
  const variables: Record<string, Valor> = {}
  let editado = false
  let contextual = $state<{ control: Control; x: number; y: number } | null>(null)
  let contenedor: HTMLElement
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
    if (!c.cambio?.length) return
    // Al escribir no se actúa en cada tecla, sino al hacer una pausa.
    clearTimeout(esperas[c.id])
    const seguido = ['texto', 'texto_largo', 'numero', 'deslizador'].includes(c.tipo)
    esperas[c.id] = setTimeout(() => hacer(c.cambio!, `cambio-${c.id}`), seguido ? 350 : 0)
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
    contenedor?.querySelector<HTMLElement>(`[data-control="${c.id}"] :is(input, select, textarea, button):not(:disabled)`)?.focus()
  }

  async function guardar(callado = false) {
    if (!tabla) throw new Fallo('Este formulario no tiene una tabla en la que guardar.')
    // Dos pulsaciones seguidas crearían dos registros.
    if (guardando) throw new Corte('detener')
    guardando = true
    try {
      await ejecutar(f.antesGuardar ?? [], entorno)
      await validar()
      await escribir()
    } finally {
      guardando = false
    }
    if (!callado) notar('Guardado')
    await ejecutar(f.alGuardar ?? [], entorno)
  }
  async function escribir() {
    if (!tabla) return
    const nuevos: Fila = {}
    for (const c of f.controles) {
      if (!CATALOGO[c.tipo].dato || !c.campo) continue
      const v = valores[c.campo] ?? null
      if (original ? v !== (original[c.campo] ?? null) : v !== null) nuevos[c.campo] = v
    }
    if (original && clave) {
      if (Object.keys(nuevos).length) original = await datos.actualizar(tabla.nombre, original[clave], nuevos)
    } else {
      original = await datos.insertar(tabla.nombre, nuevos)
    }
    valores = { ...original }
    marcar(false)
    alCambiarDatos()
  }
  /** Página del contenedor en la que está el control, para no descartarlo por estar en otra pestaña. */
  function dentroDe(c: Control, contenedor: string): number {
    for (let k: Control | undefined = c; k?.dentro; k = f.controles.find((o) => o.id === k!.dentro!.id)) if (k.dentro.id === contenedor) return k.dentro.pagina
    return 0
  }

  async function eliminar(callado = false) {
    if (!tabla || !clave) throw new Fallo('Este formulario no tiene registros que eliminar.')
    if (!original) throw new Fallo('Este registro todavía no se ha guardado.')
    if (!callado && !(await preguntar('Eliminar registro', 'El registro se borrará de forma definitiva.', 'Eliminar', true))) throw new Corte('detener')
    await datos.eliminar(tabla.nombre, original[clave])
    limpiar()
    alCambiarDatos()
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

  const lectura = (valor: Valor, tipo?: Columna['tipo']): Lectura => ({ valor, visible: mostrar(valor, tipo) })
  const DE_FECHA: Partial<Record<Control['tipo'], Columna['tipo']>> = { fecha: 'fecha', calendario: 'fecha', fecha_hora: 'fecha_hora', casilla: 'booleano', interruptor: 'booleano' }
  function deControl(c: Control): Lectura {
    if (CATALOGO[c.tipo].dato) return lectura(valorDe(c), tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo ?? DE_FECHA[c.tipo])
    if (c.tipo === 'pestanas') return lectura(String(pagina(c.id) + 1))
    return lectura(c.texto ?? '')
  }
  function leer(nombre: string, ambito: Ambito): Lectura | undefined {
    const [t, campo] = nombre.split('.')
    if (campo) {
      const fila = ambito.filas?.[t]
      const col = tablas.find((o) => o.nombre === t)?.columnas.find((k) => k.nombre === campo)
      return fila && col ? lectura(fila[campo] ?? null, col.tipo) : undefined
    }
    const { fecha, hora, segundos } = ahora()
    switch (nombre) {
      case 'hora': return lectura(`${hora}:${segundos}`)
      case 'fecha': return lectura(fecha, 'fecha')
      case 'error': return lectura(ambito.error ?? '')
      case 'vuelta': return lectura(String(ambito.vuelta ?? 0))
      case 'registro_nuevo': return lectura(!original, 'booleano')
      case 'hay_cambios': return lectura(editado, 'booleano')
    }
    const c = vivos.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase())
    if (c) return deControl(c)
    return nombre in variables ? lectura(variables[nombre]) : undefined
  }

  /** Controles que guardan el dato en sí; los demás enseñan un texto. */
  const EXACTOS: Control['tipo'][] = ['numero', 'casilla', 'interruptor', 'fecha', 'hora', 'fecha_hora', 'calendario', 'deslizador', 'progreso', 'color', 'lista', 'lista_visible', 'opciones']
  function poner(dato: string, l: Lectura) {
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
    async filas(t, condiciones, alguna) {
      // Se leen todas antes de empezar: lo que se haga con una no cambia cuáles son las demás.
      const r: Fila[] = []
      const lista = condiciones.map((k) => ({ campo: k.control, operador: k.operador, valor: ['hoy', 'ahora'].includes(k.valor.toLowerCase()) ? ahora().fecha : k.valor }))
      for (;;) {
        const p = await datos.listar(t, { condiciones: lista, alguna, limite: 1000, desplazamiento: r.length })
        r.push(...p.filas)
        if (!p.filas.length || r.length >= p.total) return r
      }
    },
    preguntar: async (p) => (await dialogo({ titulo: p.titulo || f.titulo, texto: p.texto, clase: p.clase ?? 'pregunta', aceptar: p.si, cancelar: p.no })) !== null,
    pedir: (p) => dialogo({ titulo: p.titulo || f.titulo, texto: p.texto, aceptar: 'Aceptar', cancelar: 'Cancelar', entrada: { tipo: p.entrada, opciones: p.opciones, inicial: p.inicial, obligatorio: p.obligatorio } }),
    async hacer(a) {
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
        case 'guardar': return guardar(a.callado)
        case 'eliminar': return eliminar(a.callado)
        case 'nuevo': await descartar(); return limpiar()
        case 'primero': case 'anterior': case 'siguiente': case 'ultimo': return navegar(a.tipo)
        case 'validar': return validar()
        case 'cerrar': return alCerrar()
        case 'salir': return invoke('app_salir')
        case 'refrescar': return alCambiarDatos()
        case 'abrir': return alAbrir(a.formulario, null)
        case 'informe': return invoke('ventana_informe', { informe: a.informe, condiciones: a.filtro, modo: a.modo })
        case 'mensaje': await avisar(a.titulo || f.titulo, a.texto, a.clase); return
        case 'notificar': return notar(a.texto, a.clase)
        // Si el escritorio no admite notificaciones, el aviso no se pierde.
        case 'notificar_sistema': return invoke<void>('app_notificar', { titulo: a.titulo, texto: a.texto }).catch(() => notar(a.titulo ? `${a.titulo}: ${a.texto}` : a.texto, 'informacion'))
      }
    },
  }

  /** Un error que ninguna acción «Intentar» atendió: lo que diga el formulario o, si no dice nada, un aviso. */
  async function atender(e: unknown) {
    const error = mensajeError(e)
    if (!f.alError?.length || !abierto) return notar(error, 'error')
    try {
      await ejecutar(f.alError, entorno, { error })
    } catch (otro) {
      if (!(otro instanceof Corte)) notar(mensajeError(otro), 'error')
    }
  }

  /** Cada origen espera a terminar antes de repetirse. */
  async function hacer(acciones: Accion[] | undefined, origen: string) {
    if (!acciones?.length || ocupados.has(origen)) return
    ocupados.add(origen)
    try {
      await ejecutar(acciones, entorno)
    } catch (e) {
      if (!(e instanceof Corte)) await atender(e)
    } finally {
      ocupados.delete(origen)
    }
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
    if (fuera(e)) hacer(c.entrar, `entrar-${c.id}`)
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
    await hacer(c.salir, `salir-${id}`)
  }

  // Como texto, para no reiniciar los relojes cuando cambia otra cosa.
  const relojes = $derived(vivos.filter((c) => c.tipo === 'temporizador' && c.activo).map((c) => `${c.id}|${c.intervalo ?? 1000}`).join())
  $effect(() => {
    const puestos = relojes.split(',').filter(Boolean).map((r) => {
      const [id, cada] = r.split('|')
      return setInterval(() => hacer(untrack(() => vivo(id)?.clic), id), Math.max(10, Number(cada)))
    })
    return () => puestos.forEach(clearInterval)
  })
  onMount(() => {
    hacer(f.alAbrirse, 'abrir')
    return () => {
      abierto = false
      Object.values(esperas).forEach(clearTimeout)
    }
  })

  function tecla(e: KeyboardEvent) {
    if (!dentro && document.querySelector('.fondo-dialogo')) return
    for (const c of vivos) {
      if (!c.elementos || !c.activo || (c.tipo !== 'menu_contextual' && !c.visible)) continue
      const o = todosLosElementos(c.elementos).find((o) => o.activo && o.atajo && esAtajo(o.atajo, e))
      if (!o) continue
      e.preventDefault()
      e.stopPropagation()
      return void hacer(o.acciones, o.id)
    }
  }
  function menu(e: MouseEvent, id: string | undefined) {
    const c = vivo(id)
    if (!c?.activo || !c.elementos?.length) return
    e.preventDefault()
    e.stopPropagation()
    contextual = { control: c, x: e.clientX, y: e.clientY }
  }
  const elegir = (o: unknown) => hacer((o as ElementoMenu).acciones, (o as ElementoMenu).id)
</script>

<svelte:window onkeydown={dentro ? undefined : tecla} onpointerdowncapture={() => (pulsando = true)} onpointerupcapture={() => (pulsando = false)} onpointercancelcapture={() => (pulsando = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="vivo" onkeydown={dentro ? tecla : undefined} bind:this={contenedor} style:--fondo-formulario={f.colorFondo}>
  {#if barra('menu')}{const c = $derived(barra('menu')!)}<div class="menu"><BarraMenu opciones={poder(c.elementos ?? [], c.activo)} alElegir={elegir} /></div>{/if}
  {#if barra('barra_herramientas')}{const c = $derived(barra('barra_herramientas')!)}<BarraHerramientas elementos={poder(c.elementos ?? [], c.activo)} alElegir={elegir} />{/if}
  <div class="desplaza">
    <div class="lienzo" style="min-width:{f.ancho}px;min-height:{f.alto}px" data-tauri-drag-region={ventanaDe(f).borde === 'sin_borde' && !dentro ? '' : undefined}
      oncontextmenu={(e) => menu(e, f.menu)}>
      {#each vivos as c (c.id)}
        {#if !CATALOGO[c.tipo].bandeja && seVe(f, c, pagina, (k) => vivo(k.id)!.visible)}
          <div class="control" data-control={c.id} data-nombre={c.nombre} style={posicion(c, f)} title={c.sugerencia} style:cursor={c.cursor}
            oncontextmenu={(e) => menu(e, c.menu)} ondblclick={() => hacer(c.dobleClic, `doble-${c.id}`)}
            onfocusin={(e) => entrar(e, c)} onfocusout={(e) => salir(e, c.id)}>
            <ControlVista
              control={c} {tablas} {refresco}
              valor={valorDe(c)}
              decimal={tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo !== 'entero'}
              invalido={!!errores[c.id]}
              pagina={pagina(c.id)}
              alPagina={(n) => (paginas[c.id] = n)}
              alCambiar={(v) => cambiar(c, v)}
              alPulsar={() => c.activo && hacer(c.clic, c.id)}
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
{#if contextual}
  <MenuContextual opciones={contextual.control.elementos!} x={contextual.x} y={contextual.y} alElegir={elegir} alCerrar={() => (contextual = null)} />
{/if}

<style>
  .vivo { display: flex; flex-direction: column; height: 100%; background: var(--fondo-formulario, var(--fondo)); }
  .menu { flex: none; }
  .vivo > :global(.herramientas) { flex: none; }
  .desplaza { flex: 1; min-height: 0; overflow: auto; }
  .lienzo { position: relative; width: 100%; height: 100%; }
  .control { position: absolute; }
  .motivo {
    display: none; position: absolute; top: calc(100% + 3px); left: 0; z-index: 20; width: max-content; max-width: max(100%, 240px); padding: 3px 8px;
    border-radius: 4px; background: var(--error); color: var(--superficie); font-size: 12.5px; pointer-events: none;
  }
  /* Solo el que enseña un motivo: un contenedor levantado taparía lo que lleva dentro. */
  .control:has(> .motivo):is(:focus-within, :hover) { z-index: 20; }
  .control:is(:focus-within, :hover) > .motivo { display: block; }
  .estado { flex: none; height: 26px; padding: 3px 10px; overflow: hidden; border-top: 1px solid var(--linea); background: var(--superficie); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
</style>
