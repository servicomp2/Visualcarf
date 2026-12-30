<script lang="ts">
  // Filas del panel de propiedades propias de los informes: grupos, orden, parámetros y formato condicional.
  import { relacionDe } from '../nucleo/generador'
  import Icono from '../nucleo/Icono.svelte'
  import type { Entrada } from '../nucleo/modelo'
  import { agregarGrupo, quitarGrupo, type GrupoInforme, type Informe, type Parametro, type Resalte } from '../nucleo/reporte'
  import EditorCondiciones from './EditorCondiciones.svelte'
  import { ide } from './estado.svelte'
  import { citas, comparables, PERIODOS } from './informes'
  import { ENTRADAS } from './logica'

  let { que, resaltes = [], alCambiar }: { que: 'grupos' | 'orden' | 'parametros' | 'resaltes'; resaltes?: Resalte[]; alCambiar?: (l: Resalte[]) => void } = $props()
  const r = $derived(ide.informe!)
  const t = $derived(ide.tablas.find((t) => t.nombre === r.tabla))
  const cambiar = (h: (r: Informe) => void, grupo = '') => ide.cambiar(() => h(r), grupo)
  const fecha = (campo: string) => ['fecha', 'fecha_hora'].includes(t?.columnas.find((c) => c.nombre === campo)?.tipo ?? '')

  function ponerGrupo(g: GrupoInforme, campo: string) {
    const c = t!.columnas.find((c) => c.nombre === campo)!
    const relacion = relacionDe(c, ide.tablas)
    Object.assign(g, { campo, periodo: fecha(campo) ? (g.periodo ?? 'mes') : null })
    if (relacion) g.relacion = relacion
    else delete g.relacion
  }
  function nuevoGrupo() {
    const libre = t?.columnas.find((c) => !c.clave && !r.grupos.some((g) => g.campo === c.nombre))
    if (!libre) return
    cambiar((r) => {
      agregarGrupo(r, { campo: libre.nombre, periodo: null, descendente: false, repetir: true })
      const nivel = r.grupos.length - 1
      ponerGrupo(r.grupos[nivel], libre.nombre)
      ide.rotularGrupo(nivel)
    })
  }
  function nuevoOrden() {
    const libre = t?.columnas.find((c) => !r.orden.some((o) => o.campo === c.nombre))
    if (libre) cambiar((r) => r.orden.push({ campo: libre.nombre, descendente: false }))
  }
  const ocupado = (n: string, yo: Parametro) => r.parametros.some((p) => p !== yo && p.nombre === n) || !!t?.columnas.some((c) => c.nombre === n) || ['pagina', 'paginas', 'fecha', 'hora', 'registro', 'grupo'].includes(n)
  function nuevoParametro() {
    let n = 1
    while (ocupado(`dato${n}`, {} as Parametro)) n++
    cambiar((r) => r.parametros.push({ nombre: `dato${n}`, texto: 'Escribe el dato', entrada: 'texto', opciones: [], inicial: '', obligatorio: false }))
  }
  let error = $state('')
  function renombrar(p: Parametro, e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    error = !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) ? 'Usa letras y números, sin espacios.' : ocupado(n, p) ? 'Ese nombre ya está en uso.' : ''
    if (error) return void (e.currentTarget.value = p.nombre)
    ide.cambiar(() => {
      const antes = p.nombre
      p.nombre = n
      ide.citarDeOtraForma(antes, n)
    })
  }
  const enResalte = (i: number, v: Partial<Resalte>) => alCambiar!(($state.snapshot(resaltes) as Resalte[]).map((q, k) => (k === i ? { ...q, ...v } : q)))
  const sinColor = (q: Resalte, k: 'color' | 'fondo') => {
    const { [k]: _, ...resto } = q
    return resto as Resalte
  }
</script>

<div class="lista">
  {#if que === 'grupos'}
    {#each r.grupos as g, i (i)}
      <div class="uno" data-grupo={i + 1}>
        <div class="linea">
          <select class="campo" aria-label="Grupo {i + 1}" value={g.campo} onchange={(e) => { const v = e.currentTarget.value; cambiar(() => ponerGrupo(g, v)) }}>
            {#each t?.columnas ?? [] as c (c.nombre)}<option>{c.nombre}</option>{/each}
            {#if !t?.columnas.some((c) => c.nombre === g.campo)}<option>{g.campo}</option>{/if}
          </select>
          <button title="Quitar el grupo y sus secciones" aria-label="Quitar grupo {i + 1}" onclick={() => { ide.elegirElementos([]); cambiar((r) => quitarGrupo(r, i)) }}><Icono nombre="cerrar" medida={12} /></button>
        </div>
        {#if fecha(g.campo)}<select class="campo" aria-label="Período {i + 1}" value={g.periodo ?? ''} onchange={(e) => { const v = e.currentTarget.value; cambiar(() => (g.periodo = (v || null) as GrupoInforme['periodo'])) }}>{#each PERIODOS as [k, n] (k)}<option value={k}>{n}</option>{/each}</select>{/if}
        <label><input type="checkbox" checked={g.descendente} onchange={(e) => { const v = e.currentTarget.checked; cambiar(() => (g.descendente = v)) }} />De mayor a menor</label>
        <label><input type="checkbox" checked={g.repetir} onchange={(e) => { const v = e.currentTarget.checked; cambiar(() => (g.repetir = v)) }} />Repetir el encabezado en cada página</label>
      </div>
    {/each}
    <button class="mas" disabled={!t} onclick={nuevoGrupo}><Icono nombre="mas" medida={12} />Añadir grupo</button>
  {:else if que === 'orden'}
    {#each r.orden as o, i (i)}
      <div class="linea">
        <select class="campo" aria-label="Ordenar por {i + 1}" value={o.campo} onchange={(e) => { const v = e.currentTarget.value; cambiar(() => (o.campo = v)) }}>
          {#each t?.columnas ?? [] as c (c.nombre)}<option>{c.nombre}</option>{/each}
          {#if !t?.columnas.some((c) => c.nombre === o.campo)}<option>{o.campo}</option>{/if}
        </select>
        <select class="campo" aria-label="Sentido {i + 1}" value={o.descendente ? 'z' : 'a'} onchange={(e) => { const v = e.currentTarget.value === 'z'; cambiar(() => (o.descendente = v)) }}><option value="a">Ascendente</option><option value="z">Descendente</option></select>
        <button title="Quitar" aria-label="Quitar orden {i + 1}" onclick={() => cambiar((r) => r.orden.splice(i, 1))}><Icono nombre="cerrar" medida={12} /></button>
      </div>
    {/each}
    <button class="mas" disabled={!t} onclick={nuevoOrden}><Icono nombre="mas" medida={12} />Añadir campo</button>
  {:else if que === 'parametros'}
    {#each r.parametros as p, i (i)}
      <div class="uno">
        <div class="linea">
          <input class="campo" aria-label="Nombre del dato {i + 1}" value={p.nombre} onchange={(e) => renombrar(p, e)} />
          <button title="Quitar" aria-label="Quitar dato {i + 1}" onclick={() => cambiar((r) => r.parametros.splice(i, 1))}><Icono nombre="cerrar" medida={12} /></button>
        </div>
        <input class="campo" aria-label="Pregunta {i + 1}" placeholder="Pregunta" value={p.texto} oninput={(e) => { const v = e.currentTarget.value; cambiar(() => (p.texto = v), `par-${i}`) }} />
        <select class="campo" aria-label="Clase de dato {i + 1}" value={p.entrada} onchange={(e) => { const v = e.currentTarget.value as Entrada; cambiar(() => (p.entrada = v)) }}>{#each ENTRADAS.filter(([k]) => k !== 'contrasena' && k !== 'parrafo') as [k, n] (k)}<option value={k}>{n}</option>{/each}</select>
        {#if p.entrada === 'lista'}<textarea class="campo" rows="3" aria-label="Opciones {i + 1}" placeholder="Una por línea" value={p.opciones.join('\n')} onchange={(e) => { const v = [...new Set(e.currentTarget.value.split('\n').map((s) => s.trim()).filter(Boolean))]; cambiar(() => (p.opciones = v)) }}></textarea>{/if}
        <input class="campo" aria-label="Valor inicial {i + 1}" placeholder={p.entrada === 'fecha' ? 'Valor inicial: hoy' : 'Valor inicial'} value={p.inicial} onchange={(e) => { const v = e.currentTarget.value; cambiar(() => (p.inicial = v)) }} />
        <label><input type="checkbox" checked={p.obligatorio} onchange={(e) => { const v = e.currentTarget.checked; cambiar(() => (p.obligatorio = v)) }} />Obligatorio</label>
      </div>
    {/each}
    {#if error}<p class="error">{error}</p>{/if}
    {#if r.parametros.length}<p>Úsalos en el filtro con el botón +. Si se deja vacío, esa condición no se aplica.</p>{/if}
    <button class="mas" onclick={nuevoParametro}><Icono nombre="mas" medida={12} />Pedir un dato</button>
  {:else}
    {#each resaltes as q, i (i)}
      <div class="uno">
        <EditorCondiciones condiciones={q.condiciones} campos={comparables(r, ide.tablas)} citas={citas(r, ide.tablas)} anadir="Añadir condición" alCambiar={(condiciones) => enResalte(i, { condiciones })} />
        <div class="linea colores">
          {#each [['color', 'Texto'], ['fondo', 'Fondo']] as [k, n] (k)}
            {const v = $derived(q[k as 'color' | 'fondo'])}
            <label><input type="checkbox" checked={!!v} onchange={(e) => alCambiar!(($state.snapshot(resaltes) as Resalte[]).map((o, j) => (j !== i ? o : e.currentTarget.checked ? { ...o, [k]: k === 'color' ? '#b02736' : '#fff3cd' } : sinColor(o, k as 'color'))))} />{n}</label>
            {#if v}<input type="color" aria-label="{n} del formato {i + 1}" value={v} oninput={(e) => enResalte(i, { [k]: e.currentTarget.value })} />{/if}
          {/each}
          <label><input type="checkbox" checked={!!q.negrita} onchange={(e) => enResalte(i, { negrita: e.currentTarget.checked || undefined })} />Negrita</label>
          <button title="Quitar" aria-label="Quitar formato {i + 1}" onclick={() => alCambiar!(($state.snapshot(resaltes) as Resalte[]).filter((_, j) => j !== i))}><Icono nombre="cerrar" medida={12} /></button>
        </div>
      </div>
    {/each}
    <button class="mas" onclick={() => alCambiar!([...($state.snapshot(resaltes) as Resalte[]), { condiciones: { unir: 'todas', lista: [] }, color: '#b02736' }])}><Icono nombre="mas" medida={12} />Añadir formato</button>
  {/if}
</div>

<style>
  .lista { display: grid; gap: 6px; min-width: 0; padding: 4px 8px 8px; }
  .uno { display: grid; gap: 4px; min-width: 0; padding: 6px; border: 1px solid var(--linea); border-left: 3px solid var(--acento); border-radius: 4px; }
  .linea { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .linea .campo { flex: 1; min-width: 0; }
  .colores { flex-wrap: wrap; gap: 8px; }
  label { display: flex; align-items: center; gap: 6px; font-size: 12.5px; }
  button { flex: none; display: inline-flex; align-items: center; gap: 4px; padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--resalte); }
  button:disabled { opacity: 0.5; cursor: default; }
  .mas { justify-self: start; color: var(--acento); font-size: 12.5px; }
  input[type='color'] { width: 24px; height: 20px; padding: 1px; border: 1px solid var(--borde); border-radius: 2px; background: none; }
  p { color: var(--tenue); font-size: 12px; }
  .error { color: var(--error); }
</style>
