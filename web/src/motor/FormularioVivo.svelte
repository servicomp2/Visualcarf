<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { onMount, untrack } from 'svelte'
  import { claveDe, datos, mensajeError, mostrar } from '../nucleo/api'
  import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
  import BarraHerramientas from '../nucleo/BarraHerramientas.svelte'
  import BarraMenu from '../nucleo/BarraMenu.svelte'
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { esAtajo, fallo } from '../nucleo/formato'
  import { todosLosElementos } from '../nucleo/generador'
  import { posicion } from '../nucleo/geometria'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { CATALOGO, seVe, ventanaDe, type Accion, type Control, type ElementoMenu, type Fila, type Formulario, type Tabla, type Valor } from '../nucleo/modelo'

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
  let faltan = $state<string[]>([])
  let editado = false
  let contextual = $state<{ control: Control; x: number; y: number } | null>(null)
  let contenedor: HTMLElement
  const ocupados = new Set<string>()

  const vivos = $derived(f.controles.map((c) => (cambios[c.id] ? { ...c, ...cambios[c.id] } : c)))
  const vivo = (id: string | undefined) => vivos.find((c) => c.id === id)
  const barra = (tipo: Control['tipo']) => vivos.find((c) => c.tipo === tipo && c.visible)
  const pagina = (id: string) => paginas[id] ?? 0
  const valorDe = (c: Control): Valor => (c.campo ? valores[c.campo] : locales[c.id]) ?? null
  const poder = (lista: ElementoMenu[], activo: boolean): ElementoMenu[] => (activo ? lista : lista.map((e) => ({ ...e, activo: false })))

  function ahora() {
    const d = new Date()
    const n = (v: number) => String(v).padStart(2, '0')
    return { fecha: `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}`, hora: `${n(d.getHours())}:${n(d.getMinutes())}`, segundos: n(d.getSeconds()) }
  }
  function convertir(c: Control, v: string): Valor {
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
  function cambiar(c: Control, v: Valor) {
    if (c.campo) {
      valores[c.campo] = v
      marcar(true)
    } else locales[c.id] = v
    faltan = faltan.filter((id) => id !== c.id)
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

  async function guardar(): Promise<boolean> {
    if (!tabla) return false
    const revisados = vivos.filter((c) => CATALOGO[c.tipo].dato && seVe(f, c, (id) => dentroDe(c, id), (k) => vivo(k.id)!.visible))
    const malos = revisados.map((c) => [c, fallo(c, valorDe(c))] as const).filter(([, m]) => m)
    faltan = malos.map(([c]) => c.id)
    if (malos.length) {
      const [c, motivo] = malos[0]
      descubrir(c)
      await Promise.resolve()
      contenedor.querySelector<HTMLElement>(`[data-control="${c.id}"] :is(input, select, textarea, button)`)?.focus()
      notar(motivo!, 'error')
      return false
    }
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
    notar('Guardado')
    return true
  }
  /** Página del contenedor en la que está el control, para no descartarlo por estar en otra pestaña. */
  function dentroDe(c: Control, contenedor: string): number {
    for (let k: Control | undefined = c; k?.dentro; k = f.controles.find((o) => o.id === k!.dentro!.id)) if (k.dentro.id === contenedor) return k.dentro.pagina
    return 0
  }

  async function eliminar(): Promise<boolean> {
    if (!tabla || !clave) return false
    if (!original) {
      notar('Este registro todavía no se ha guardado.', 'error')
      return false
    }
    if (!(await preguntar('Eliminar registro', 'El registro se borrará de forma definitiva.', 'Eliminar', true))) return false
    await datos.eliminar(tabla.nombre, original[clave])
    limpiar()
    alCambiarDatos()
    notar('Registro eliminado')
    return true
  }

  function limpiar() {
    original = null
    valores = vacio()
    faltan = []
    marcar(false)
  }

  const descartar = async () => !editado || preguntar('Hay cambios sin guardar', 'Si continúas, se perderán.', 'Descartar cambios', true)

  async function navegar(a: 'primero' | 'anterior' | 'siguiente' | 'ultimo'): Promise<boolean> {
    if (!tabla || !clave || !(await descartar())) return false
    const desde = a === 'primero' || a === 'ultimo' || !original ? null : original[clave]
    const fila = await datos.vecino(tabla.nombre, desde, desde === null ? a !== 'ultimo' && a !== 'anterior' : a === 'siguiente')
    if (!fila) {
      notar(desde === null ? 'Todavía no hay registros.' : 'No hay más registros.', 'error')
      return false
    }
    original = fila
    valores = { ...fila }
    faltan = []
    marcar(false)
    return true
  }

  /** Sustituye {fecha}, {hora} y {nombreDeUnControl} por su valor. */
  function componer(texto: string): string {
    return texto.replace(/\{([\p{L}\p{N}_]+)\}/gu, (todo, n: string) => {
      const { fecha, hora, segundos } = ahora()
      if (n === 'hora') return `${hora}:${segundos}`
      if (n === 'fecha') return mostrar(fecha, 'fecha')
      const c = vivos.find((c) => c.nombre.toLowerCase() === n.toLowerCase())
      if (!c) return todo
      return CATALOGO[c.tipo].dato ? mostrar(valorDe(c), tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo) : (c.texto ?? '')
    })
  }

  function poner(c: Control, texto: string) {
    if (CATALOGO[c.tipo].dato) cambiar(c, convertir(c, texto))
    else if (c.tipo === 'pestanas') paginas[c.id] = Math.min((c.paginas?.length ?? 1) - 1, Math.max(0, (Math.round(Number(texto)) || 1) - 1))
    else cambios[c.id] = { ...cambios[c.id], texto }
  }

  async function una(a: Accion): Promise<boolean> {
    if ('control' in a) {
      const c = vivo(a.control)
      if (!c) return false
      if (a.tipo === 'poner') poner(c, componer(a.valor))
      else if (a.tipo === 'sumar') {
        const actual = Number(CATALOGO[c.tipo].dato ? valorDe(c) : c.texto) || 0
        // Se redondea para que 0,1 + 0,2 no deje decimales sobrantes.
        poner(c, String(Number((actual + (Number(componer(a.valor).replace(',', '.')) || 0)).toFixed(6))))
      } else if (a.tipo === 'mostrar' || a.tipo === 'ocultar') cambios[c.id] = { ...cambios[c.id], visible: a.tipo === 'mostrar' }
      else cambios[c.id] = { ...cambios[c.id], activo: a.tipo === 'activar' }
      return true
    }
    switch (a.tipo) {
      case 'guardar': return guardar()
      case 'eliminar': return eliminar()
      case 'nuevo': if (!(await descartar())) return false; limpiar(); return true
      case 'primero': case 'anterior': case 'siguiente': case 'ultimo': return navegar(a.tipo)
      case 'cerrar': alCerrar(); return true
      case 'salir': await invoke('app_salir'); return true
      case 'refrescar': alCambiarDatos(); return true
      case 'abrir': alAbrir(a.formulario, null); return true
      case 'mensaje': await avisar(f.titulo, componer(a.texto)); return true
    }
  }

  /** En orden; si una no se completa, las siguientes no se ejecutan. Cada origen espera a terminar antes de repetirse. */
  async function hacer(acciones: Accion[] | undefined, origen = 'pulsar') {
    if (!acciones?.length || ocupados.has(origen)) return
    ocupados.add(origen)
    try {
      for (const a of acciones) if (!(await una(a))) break
    } catch (e) {
      notar(mensajeError(e), 'error')
    } finally {
      ocupados.delete(origen)
    }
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
    return () => Object.values(esperas).forEach(clearTimeout)
  })

  function tecla(e: KeyboardEvent) {
    if (!dentro && document.querySelector('.fondo-dialogo')) return
    for (const c of vivos) {
      if (!c.elementos || !c.activo || (c.tipo !== 'menu_contextual' && !c.visible)) continue
      const o = todosLosElementos(c.elementos).find((o) => o.activo && o.atajo && esAtajo(o.atajo, e))
      if (!o) continue
      e.preventDefault()
      e.stopPropagation()
      return void hacer(o.acciones)
    }
  }
  function menu(e: MouseEvent, id: string | undefined) {
    const c = vivo(id)
    if (!c?.activo || !c.elementos?.length) return
    e.preventDefault()
    e.stopPropagation()
    contextual = { control: c, x: e.clientX, y: e.clientY }
  }
  const elegir = (o: unknown) => hacer((o as ElementoMenu).acciones)
</script>

<svelte:window onkeydown={dentro ? undefined : tecla} />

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
            oncontextmenu={(e) => menu(e, c.menu)} ondblclick={() => hacer(c.dobleClic)}>
            <ControlVista
              control={c} {tablas} {refresco}
              valor={valorDe(c)}
              decimal={tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo !== 'entero'}
              invalido={faltan.includes(c.id)}
              pagina={pagina(c.id)}
              alPagina={(n) => (paginas[c.id] = n)}
              alCambiar={(v) => cambiar(c, v)}
              alPulsar={() => c.activo && hacer(c.clic)}
              alNavegar={(a) => hacer([a])}
              alAbrir={c.alAbrir ? (fila) => alAbrir(c.alAbrir!, fila) : undefined}
            />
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
  .estado { flex: none; height: 26px; padding: 3px 10px; overflow: hidden; border-top: 1px solid var(--linea); background: var(--superficie); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
</style>
