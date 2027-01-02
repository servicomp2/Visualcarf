<script lang="ts">
  import { recorrer, listasDe, renombrarVariable } from '../nucleo/acciones'
  import Icono from '../nucleo/Icono.svelte'
  import type { Accion, Procedimiento } from '../nucleo/modelo'
  import Acciones from './Acciones.svelte'
  import { ide } from './estado.svelte'
  import { SISTEMA } from './logica'
  import { renombrarUnidadEnCodigo } from './renombrar'

  let { procedimiento: q }: { procedimiento: Procedimiento } = $props()
  const NOMBRE = /^[\p{L}_][\p{L}\p{N}_]*$/u
  let error = $state('')
  const usos = $derived(ide.usosDe(q.id))
  const otra = (n: string) => ide.proyecto!.procedimientos!.some((o) => o.id !== q.id && o.nombre.toLowerCase() === n.toLowerCase())

  function renombrar(e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    error = !NOMBRE.test(n) ? 'Usa letras y números, sin espacios.' : otra(n) ? 'Ese nombre ya está en uso.' : ''
    if (!error && ide.conCodigo) error = ide.malNombreDeUnidad(n, q.id)
    if (!error)
      ide.cambiar(() => {
        renombrarUnidadEnCodigo(ide.proyecto!, q.nombre, n)
        q.nombre = n
      })
  }
  /** Las acciones que lo llaman, en todo el proyecto. */
  function llamadas() {
    const p = ide.proyecto!
    return [...p.formularios.flatMap((f) => listasDe(f).map((l) => l.acciones)), ...p.procedimientos!.map((o) => o.acciones)]
      .flatMap((l) => [...recorrer(l)].map((r) => r.accion)).filter((a): a is Extract<Accion, { tipo: 'llamar' }> => a.tipo === 'llamar' && a.procedimiento === q.id)
  }
  function dato(i: number, e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    const antes = q.parametros[i]
    if (n === antes) return
    error = !NOMBRE.test(n) ? 'Usa letras y números, sin espacios.' : q.parametros.includes(n) || SISTEMA.some(([k]) => k === n) ? 'Ese nombre ya está en uso.' : ''
    if (error) return void (e.currentTarget.value = antes)
    ide.cambiar(() => {
      q.parametros[i] = n
      q.acciones = renombrarVariable($state.snapshot(q.acciones) as Accion[], antes, n)
      for (const a of llamadas()) for (const d of a.datos) if (d.nombre === antes) d.nombre = n
    })
  }
  function anadir() {
    let n = 1
    while (q.parametros.includes(`dato${n}`)) n++
    ide.cambiar(() => q.parametros.push(`dato${n}`))
  }
  function quitar(i: number) {
    ide.cambiar(() => {
      const [n] = q.parametros.splice(i, 1)
      for (const a of llamadas()) a.datos = a.datos.filter((d) => d.nombre !== n)
    })
  }
</script>

<div class="editor">
  <header>
    <Icono nombre="procedimiento" medida={20} />
    <input class="campo" aria-label="Nombre del procedimiento" id="proc-nombre" value={q.nombre} onchange={renombrar} />
    {#if ide.conCodigo && q.acciones.length}<button class="btn" title="Pasa a ser una función de un módulo" onclick={() => ide.procedimientoACodigo(q)}><Icono nombre="codigo" />Pasar a código</button>{/if}
    <button class="btn peligro" onclick={() => ide.eliminarProcedimiento(q)}>Eliminar</button>
  </header>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <p class="ayuda">Acciones que se usan desde varios sitios con «Usar un procedimiento». {usos.length ? `Se usa en: ${usos.join(', ')}.` : 'Todavía no se usa.'}</p>
  <h3>Datos que recibe</h3>
  <div class="datos">
    {#each q.parametros as n, i (i)}
      <span><input class="campo" aria-label="Dato {i + 1}" value={n} onchange={(e) => dato(i, e)} /><button title="Quitar" aria-label="Quitar {n}" onclick={() => quitar(i)}><Icono nombre="cerrar" medida={12} /></button></span>
    {/each}
    <button class="btn" onclick={anadir}><Icono nombre="mas" />Añadir dato</button>
  </div>
  <h3>Qué hace</h3>
  <Acciones acciones={q.acciones} titulo={q.nombre} lugar={{ procedimiento: q.id }} alCambiar={(a) => ide.cambiar(() => (q.acciones = a), `proc.${q.id}`)} />
  <p class="ayuda">Con «Devolver un valor», quien lo usa recibe el resultado.</p>
</div>

<style>
  .editor { height: 100%; padding: 24px 28px; overflow: auto; }
  .editor > :global(*) { max-width: 860px; }
  header { display: flex; align-items: center; gap: 10px; }
  header .campo { flex: 1; font-size: 17px; font-weight: 600; }
  h3 { margin: 22px 0 8px; font-size: 15px; }
  .ayuda { margin-top: 8px; color: var(--tenue); }
  .datos { display: flex; flex-wrap: wrap; gap: 8px; }
  .datos span { display: flex; }
  .datos .campo { width: 150px; }
  .datos span button { width: 26px; border: 0; background: none; cursor: pointer; }
  .editor > :global(.acciones) { padding: 0; }
</style>
