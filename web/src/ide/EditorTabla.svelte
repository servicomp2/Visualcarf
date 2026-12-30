<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import { columnasRejilla } from '../nucleo/generador'
  import { crearControl, crearFormulario, type Columna, type Tabla, type Tipo } from '../nucleo/modelo'
  import Rejilla from '../nucleo/Rejilla.svelte'
  import { ide } from './estado.svelte'

  let { tabla }: { tabla: Tabla | null } = $props()

  const TIPOS: [Tipo, string][] = [
    ['texto', 'Texto'], ['texto_largo', 'Texto largo'], ['entero', 'Número entero'], ['decimal', 'Número decimal'],
    ['booleano', 'Sí / No'], ['fecha', 'Fecha'], ['fecha_hora', 'Fecha y hora'],
  ]
  const vacia = (): Columna => ({ nombre: '', tipo: 'texto', obligatoria: false, clave: false, automatica: false, referencia: null })

  let nombre = $state('')
  let campos = $state<Columna[]>([
    { ...vacia(), nombre: 'id', tipo: 'entero', clave: true, automatica: true },
    vacia(),
  ])
  let nuevo = $state<Columna>(vacia())
  let error = $state('')
  let ocupado = $state(false)

  const muestra = $derived(
    tabla && crearControl(crearFormulario('f', 'f'), 'rejilla', 0, 0, { tabla: tabla.nombre, columnas: columnasRejilla(tabla, ide.tablas, 12) }),
  )

  async function hacer(orden: string, datos: Record<string, unknown>, despues?: () => void): Promise<boolean> {
    error = ''
    ocupado = true
    try {
      await invoke(orden, datos)
      await ide.leerTablas()
      despues?.()
      return true
    } catch (e) {
      error = mensajeError(e)
      return false
    } finally {
      ocupado = false
    }
  }

  function crear(e: SubmitEvent) {
    e.preventDefault()
    const t = { nombre: nombre.trim(), columnas: $state.snapshot(campos).filter((c) => c.nombre.trim()).map((c) => ({ ...c, nombre: c.nombre.trim() })) }
    hacer('tabla_crear', { tabla: t }, () => {
      ide.mostrar({ que: 'tabla', nombre: t.nombre })
      notar(`Tabla «${t.nombre}» creada`)
    })
  }

  function agregar(e: SubmitEvent) {
    e.preventDefault()
    hacer('columna_agregar', { tabla: tabla!.nombre, columna: { ...$state.snapshot(nuevo), nombre: nuevo.nombre.trim() } }, () => (nuevo = vacia()))
  }

  async function renombrar(c: Columna, campo: HTMLInputElement) {
    const actual = c.nombre
    const otro = campo.value.trim()
    if (!otro || otro === actual) return void (campo.value = actual)
    const t = tabla!.nombre
    const bien = await hacer('columna_renombrar', { tabla: t, actual, nuevo: otro }, () => {
      // Los formularios siguen apuntando al mismo campo.
      ide.cambiar(() => {
        for (const f of ide.proyecto!.formularios)
          for (const k of f.controles) {
            if (f.tabla === t && k.campo === actual) k.campo = otro
            for (const r of [k.relacion, k.grafico?.relacion, ...(k.columnas ?? []).map((q) => q.relacion)])
              if (r?.tabla === t && r.mostrar === actual) r.mostrar = otro
            if (k.tabla !== t) continue
            for (const q of k.columnas ?? []) if (q.campo === actual) q.campo = otro
            if (k.grafico?.grupo === actual) k.grafico.grupo = otro
            if (k.grafico?.campo === actual) k.grafico.campo = otro
          }
      })
    })
    if (!bien) campo.value = actual
  }

  async function quitar(c: Columna) {
    if (await preguntar('Eliminar campo', `Se borrará «${c.nombre}» con todos sus datos. No se puede deshacer.`, 'Eliminar campo', true))
      hacer('columna_eliminar', { tabla: tabla!.nombre, columna: c.nombre })
  }

  async function eliminar() {
    const t = tabla!.nombre
    if (await preguntar('Eliminar tabla', `Se borrará «${t}» con todos sus registros. No se puede deshacer.`, 'Eliminar tabla', true))
      hacer('tabla_eliminar', { tabla: t }, () => ide.mostrar(null))
  }

  /** Una relación guarda la clave de la otra tabla, así que comparte su tipo. */
  function relacionar(c: Columna, otra: string) {
    c.referencia = otra || null
    const clave = ide.tablas.find((t) => t.nombre === otra)?.columnas.find((k) => k.clave)
    if (clave) c.tipo = clave.tipo
  }
  function hacerClave(c: Columna) {
    for (const o of campos) Object.assign(o, { clave: o === c, automatica: o === c && o.tipo === 'entero' })
  }
  const nombreTipo = (c: Columna) => TIPOS.find(([t]) => t === c.tipo)?.[1] ?? c.nativo
</script>

{#snippet tipoDe(c: Columna)}
  <select class="campo" aria-label="Tipo" bind:value={c.tipo} disabled={!!c.referencia} onchange={() => (c.automatica = c.clave && c.tipo === 'entero')}>
    {#each TIPOS as [v, t] (v)}<option value={v}>{t}</option>{/each}
  </select>
{/snippet}
{#snippet relacionDe(c: Columna)}
  <select class="campo" aria-label="Se relaciona con" value={c.referencia ?? ''} disabled={c.clave} onchange={(e) => relacionar(c, e.currentTarget.value)}>
    <option value="">—</option>
    {#each ide.tablas as t (t.nombre)}<option>{t.nombre}</option>{/each}
  </select>
{/snippet}

<div class="editor">
  {#if !tabla}
    <form onsubmit={crear}>
      <h2>Tabla nueva</h2>
      <!-- svelte-ignore a11y_autofocus -->
      <label class="nombre">Nombre<input class="campo" id="tabla-nombre" bind:value={nombre} required autofocus placeholder="clientes" /></label>
      <table>
        <thead><tr><th>Campo</th><th>Tipo</th><th>Se relaciona con</th><th>Obligatorio</th><th>Clave</th><th></th></tr></thead>
        <tbody>
          {#each campos as c, i (c)}
            <tr>
              <td><input class="campo" aria-label="Nombre del campo {i + 1}" bind:value={c.nombre} /></td>
              <td>{@render tipoDe(c)}</td>
              <td>{@render relacionDe(c)}</td>
              <td class="centro"><input type="checkbox" aria-label="Obligatorio" bind:checked={c.obligatoria} disabled={c.clave} /></td>
              <td class="centro"><input type="radio" name="clave" aria-label="Clave" checked={c.clave} onchange={() => hacerClave(c)} /></td>
              <td><button type="button" class="cerrar" aria-label="Quitar campo {i + 1}" disabled={c.clave} onclick={() => campos.splice(i, 1)}>×</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="ayuda">La clave identifica cada registro. Si es un número entero, se numera sola.</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="botones">
        <button type="button" class="btn" onclick={() => campos.push(vacia())}>Añadir campo</button>
        <button class="btn principal" disabled={ocupado}>Crear tabla</button>
      </div>
    </form>
  {:else}
    <header>
      <h2><Icono nombre="tabla" medida={20} /> {tabla.nombre}</h2>
      <button class="btn peligro" onclick={eliminar} disabled={ocupado}>Eliminar tabla</button>
      <button class="btn principal" onclick={() => ide.generar(tabla!)} disabled={ocupado}><Icono nombre="formulario" />Generar pantallas</button>
      <button class="btn" onclick={() => (ide.creandoInforme = { tabla: tabla!.nombre })} disabled={ocupado}><Icono nombre="reporte" />Crear informe</button>
    </header>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <form onsubmit={agregar}>
      <table>
        <thead><tr><th>Campo</th><th>Tipo</th><th>Se relaciona con</th><th></th><th></th></tr></thead>
        <tbody>
          {#each tabla.columnas as c (c.nombre)}
            <tr>
              <td><input class="campo" aria-label="Nombre del campo {c.nombre}" value={c.nombre} disabled={ocupado} onchange={(e) => renombrar(c, e.currentTarget)} /></td>
              <td>{nombreTipo(c)}</td>
              <td>{c.referencia ?? '—'}</td>
              <td>{c.clave ? (c.automatica ? 'Clave automática' : 'Clave') : c.obligatoria ? 'Obligatorio' : ''}</td>
              <td><button type="button" class="cerrar" aria-label="Eliminar campo {c.nombre}" disabled={c.clave || ocupado} onclick={() => quitar(c)}>×</button></td>
            </tr>
          {/each}
          <tr>
            <td><input class="campo" aria-label="Campo nuevo" placeholder="Campo nuevo" bind:value={nuevo.nombre} required /></td>
            <td>{@render tipoDe(nuevo)}</td>
            <td>{@render relacionDe(nuevo)}</td>
            <td><button class="btn" disabled={ocupado}>Añadir</button></td>
            <td></td>
          </tr>
        </tbody>
      </table>
    </form>
    <h3>Registros</h3>
    <div class="datos">{#key tabla.nombre}<Rejilla control={muestra!} tablas={ide.tablas} refresco={ide.refresco} />{/key}</div>
  {/if}
</div>

<style>
  .editor { height: 100%; padding: 24px 28px; overflow: auto; }
  .editor > *, form > * { max-width: 860px; }
  header { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
  header h2 { flex: 1; }
  h2 { font-size: 20px; }
  h3 { margin: 28px 0 10px; font-size: 15px; }
  .nombre { display: grid; gap: 4px; width: 300px; margin: 14px 0; font-weight: 500; }
  .nombre input { font-weight: 400; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 6px 8px; border-bottom: 1px solid var(--linea); color: var(--tenue); font-weight: 500; text-align: left; }
  td { padding: 4px 8px; border-bottom: 1px solid var(--linea); }
  td .campo { min-height: 28px; padding: 3px 7px; }
  td .btn { min-height: 28px; }
  .centro { text-align: center; }
  .ayuda { margin: 12px 0; color: var(--tenue); }
  .botones { display: flex; justify-content: space-between; margin-top: 16px; }
  .datos { height: 340px; }
  .error { margin: 0 0 12px; }
  .cerrar:disabled { opacity: 0.3; cursor: default; }
</style>
