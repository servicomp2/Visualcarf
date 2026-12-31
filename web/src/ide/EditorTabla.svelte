<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import Icono from '../nucleo/Icono.svelte'
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import { listasDe, recorrer } from '../nucleo/acciones'
  import { columnasRejilla, detallesDe } from '../nucleo/generador'
  import { untrack } from 'svelte'
  import { aTitulo, crearControl, crearFormulario, type Columna, type Tabla, type Tipo } from '../nucleo/modelo'
  import { claveDe } from '../nucleo/api'
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { Detalle } from '../nucleo/detalle.svelte'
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

  /** Con clave, los registros se escriben aquí mismo; sin ella, solo se ven. */
  const muestra = $derived.by(() => {
    if (!tabla) return null
    const columnas = columnasRejilla(tabla, ide.tablas, 100)
    const vistas = new Set(columnas.map((c) => c.campo))
    // Primero la clave; los textos largos, al final.
    const resto = tabla.columnas.filter((c) => !vistas.has(c.nombre)).map((c) => ({ campo: c.nombre, titulo: aTitulo(c.nombre) }))
    const claves = resto.filter((c) => tabla.columnas.find((k) => k.nombre === c.campo)!.clave)
    return crearControl(crearFormulario('f', 'f'), 'rejilla', 0, 0, { tabla: tabla.nombre, columnas: [...claves, ...columnas, ...resto.filter((c) => !claves.includes(c))], editable: !!claveDe(tabla), buscador: true })
  })
  const detalle = new Detalle(() => muestra!, () => ide.tablas)
  const releer = () => detalle.cargar({})
  let espera: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    void [ide.refresco, detalle.pagina]
    if (muestra?.editable) untrack(() => { if (!detalle.pendiente) releer() })
  })
  const hijas = $derived(tabla ? detallesDe(tabla, ide.tablas) : [])
  let hija = $state('')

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
            for (const c of ['enlace', 'mostrar', 'detalle', 'campoImagen', 'padre'] as const) if (k[c] === actual) k[c] = otro
            for (const q of k.filtro?.lista ?? []) if (q.control === actual) q.control = otro
            for (const q of k.columnas ?? []) {
              if (q.formula) q.formula = q.formula.replaceAll(`{${actual}}`, `{${otro}}`)
              if (q.copiar?.columna === actual) q.copiar.columna = otro
            }
            for (const q of k.columnas ?? []) if (q.campo === actual) q.campo = otro
            if (k.grafico?.grupo === actual) k.grafico.grupo = otro
            if (k.grafico?.campo === actual) k.grafico.campo = otro
          }
        // Y las acciones que trabajan con esta tabla.
        const p = ide.proyecto!
        for (const l of [...p.formularios.flatMap((f) => listasDe(f).map((l) => l.acciones)), ...(p.procedimientos ?? []).map((q) => q.acciones)])
          for (const { accion: a } of recorrer(l)) {
            if (!('tabla' in a) || a.tabla !== t) continue
            if ('filtro' in a) for (const q of a.filtro.lista) if (q.control === actual) q.control = otro
            if ('valores' in a) for (const v of a.valores) if (v.nombre === actual) v.nombre = otro
            if ('campo' in a && a.campo === actual) a.campo = otro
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
      <label class="nombre">Nombre<input class="campo" id="tabla-nombre" bind:value={nombre} required {@attach enfocar} placeholder="clientes" /></label>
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
      {#if hijas.length}
        <label class="hija">Con las líneas de<select class="campo" aria-label="Tabla de detalle" bind:value={hija}><option value="">Ninguna</option>{#each hijas as t (t.nombre)}<option>{t.nombre}</option>{/each}</select></label>
      {/if}
      <button class="btn principal" onclick={() => ide.generar(tabla!, hijas.find((t) => t.nombre === hija))} disabled={ocupado}><Icono nombre="formulario" />Generar pantallas</button>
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
    <p class="nota">{muestra?.editable ? 'Escribe en la tabla para cambiar los datos. Cada fila se guarda al salir de ella.' : 'Esta tabla no tiene un campo clave: sus registros solo se pueden ver.'}</p>
    <div class="datos">{#key tabla.nombre}<ControlVista control={muestra!} tablas={ide.tablas} refresco={ide.refresco} {detalle} alGuardarDetalle={() => ide.refresco++}
      alBuscarDetalle={() => { clearTimeout(espera); espera = setTimeout(releer, 250) }} preguntarBorrar={() => preguntar('Eliminar registro', 'No se puede deshacer.', 'Eliminar', true)} />{/key}</div>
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
  .hija { display: flex; align-items: center; gap: 6px; font-size: 13px; }
  .nota { margin: -6px 0 8px; color: var(--tenue); font-size: 13px; }
  .datos { height: 340px; }
  .error { margin: 0 0 12px; }
  .cerrar:disabled { opacity: 0.3; cursor: default; }
</style>
