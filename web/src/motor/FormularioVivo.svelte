<script lang="ts">
  import { untrack } from 'svelte'
  import { claveDe, datos, mensajeError } from '../nucleo/api'
  import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { posicion } from '../nucleo/geometria'
  import { CATALOGO, type Accion, type Control, type Fila, type Formulario, type Tabla, type Valor } from '../nucleo/modelo'

  interface Props {
    formulario: Formulario
    tablas: Tabla[]
    /** Registro que se edita; sin él, se crea uno nuevo. */
    registro?: Fila | null
    refresco: number
    alAbrir: (formulario: string, registro: Fila | null) => void
    alCerrar: () => void
    alCambiarDatos: () => void
    alEditar?: (hayCambios: boolean) => void
  }
  let { formulario: f, tablas, registro = null, refresco, alAbrir, alCerrar, alCambiarDatos, alEditar }: Props = $props()

  const tabla = $derived(tablas.find((t) => t.nombre === f.tabla))
  const clave = $derived(claveDe(tabla)?.nombre)
  let original = $state.raw<Fila | null>(untrack(() => registro))
  let valores = $state<Fila>(untrack(() => ({ ...(registro ?? vacio()) })))
  let faltan = $state<string[]>([])
  let ocupado = $state(false)
  let contenedor: HTMLElement

  // Una casilla sin marcar vale «no», no «sin dato».
  function vacio(): Fila {
    return Object.fromEntries(f.controles.filter((c) => c.tipo === 'casilla' && c.campo).map((c) => [c.campo!, false]))
  }

  function cambiar(c: Control, v: Valor) {
    if (!c.campo) return
    valores[c.campo] = v
    faltan = faltan.filter((id) => id !== c.id)
    alEditar?.(true)
  }

  async function guardar(): Promise<boolean> {
    if (!tabla) return false
    const vacios = f.controles.filter((c) => c.campo && c.obligatorio && c.visible && (valores[c.campo] ?? '') === '')
    faltan = vacios.map((c) => c.id)
    if (vacios.length) {
      contenedor.querySelector<HTMLElement>(`[data-control="${vacios[0].id}"] :is(input, select, textarea)`)?.focus()
      notar('Completa los campos marcados.', 'error')
      return false
    }
    const cambios: Fila = {}
    for (const c of f.controles) {
      if (!CATALOGO[c.tipo].dato || !c.campo) continue
      const v = valores[c.campo] ?? null
      if (original ? v !== (original[c.campo] ?? null) : v !== null) cambios[c.campo] = v
    }
    if (original && clave) {
      if (Object.keys(cambios).length) original = await datos.actualizar(tabla.nombre, original[clave], cambios)
    } else {
      original = await datos.insertar(tabla.nombre, cambios)
    }
    valores = { ...original }
    alEditar?.(false)
    alCambiarDatos()
    notar('Guardado')
    return true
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
    alEditar?.(false)
  }

  async function una(a: Accion): Promise<boolean> {
    switch (a.tipo) {
      case 'guardar': return guardar()
      case 'eliminar': return eliminar()
      case 'nuevo': limpiar(); return true
      case 'cerrar': alCerrar(); return true
      case 'refrescar': alCambiarDatos(); return true
      case 'abrir': alAbrir(a.formulario, null); return true
      case 'mensaje': await avisar(f.titulo, a.texto); return true
    }
  }

  /** En orden; si una no se completa, las siguientes no se ejecutan. */
  async function pulsar(acciones: Accion[]) {
    if (ocupado) return
    ocupado = true
    try {
      for (const a of acciones) if (!(await una(a))) break
    } catch (e) {
      notar(mensajeError(e), 'error')
    } finally {
      ocupado = false
    }
  }
</script>

<div class="lienzo" style="min-width:{f.ancho}px;min-height:{f.alto}px" bind:this={contenedor}>
  {#each f.controles as c (c.id)}
    {#if c.visible}
      <div class="control" data-control={c.id} style={posicion(c, f)}>
        <ControlVista
          control={c} {tablas} {refresco}
          valor={c.campo ? (valores[c.campo] ?? null) : null}
          decimal={tabla?.columnas.find((k) => k.nombre === c.campo)?.tipo !== 'entero'}
          invalido={faltan.includes(c.id)}
          alCambiar={(v) => cambiar(c, v)}
          alPulsar={() => pulsar(c.clic ?? [])}
          alAbrir={c.alAbrir ? (fila) => alAbrir(c.alAbrir!, fila) : undefined}
        />
      </div>
    {/if}
  {/each}
</div>

<style>
  .lienzo { position: relative; width: 100%; height: 100%; }
  .control { position: absolute; }
</style>
