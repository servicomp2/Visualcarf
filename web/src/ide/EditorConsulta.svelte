<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { untrack } from 'svelte'
  import { mensajeError, mostrar } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import type { Calculo, Columna, Consulta, Fila, FiltroConsulta, FuenteConsulta, Operador, Periodo, SalidaConsulta } from '../nucleo/modelo'
  import { agregarFuente, agregarSalida, CALCULOS, calculosDe, conTotales, nombreFuente, PERIODOS, quitarFuente, quitarSalida, renombrarSalida } from './consultas'
  import { ide } from './estado.svelte'
  import { llevaValor, operadoresDeCampo } from './logica'
  import { renombrarCampo } from './renombrar'
  import { iconoCampo } from './tablas'

  let { consulta: c }: { consulta: Consulta } = $props()
  const cambiar = (hacer: (c: Consulta) => void, grupo = '') => ide.cambiarConsulta(c, hacer, grupo && `${c.id}${grupo}`)

  const columnasDe = (f: FuenteConsulta | undefined): Columna[] => ide.tablas.find((t) => t.nombre === f?.tabla)?.columnas ?? []
  const columna = (de: string, campo: string) => columnasDe(c.fuentes.find((f) => f.id === de)).find((k) => k.nombre === campo)
  const esta = (f: FuenteConsulta, k: Columna) => c.campos.find((s) => s.de === f.id && s.campo === k.nombre)
  const marcar = (f: FuenteConsulta, k: Columna) => cambiar((c) => { const s = esta(f, k); if (s) quitarSalida(c, s); else agregarSalida(c, f.id, k.nombre) })
  const clave = (de: string, campo: string) => `${de}|${campo}`
  const partir = (v: string) => { const [de, campo] = v.split('|'); return { de, campo } }

  function nombrar(s: SalidaConsulta, e: Event & { currentTarget: HTMLInputElement }) {
    const ahora = e.currentTarget.value.trim()
    const antes = s.nombre
    if (ahora === antes) return
    const prueba = $state.snapshot(c) as Consulta
    const fallo = renombrarSalida(prueba, prueba.campos[c.campos.indexOf(s)], ahora)
    if (fallo) {
      e.currentTarget.value = antes
      return notar(fallo, 'error')
    }
    cambiar((c) => {
      renombrarSalida(c, s, ahora)
      // Los formularios e informes que leen esa columna la siguen encontrando.
      renombrarCampo(ide.proyecto!, c.nombre, antes, ahora)
    })
  }
  function calcular(s: SalidaConsulta, v: string) {
    cambiar(() => {
      delete s.total
      delete s.periodo
      if (v.startsWith('p:')) s.periodo = v.slice(2) as Periodo
      else if (v) s.total = v as Calculo
    })
  }
  const mover = (i: number, d: number) => cambiar((c) => { const [s] = c.campos.splice(i, 1); c.campos.splice(i + d, 0, s) })
  function ordenar(s: SalidaConsulta, v: string) {
    cambiar((c) => {
      const o = c.orden.find((o) => o.nombre === s.nombre)
      if (!v) c.orden = c.orden.filter((o) => o.nombre !== s.nombre)
      else if (o) o.descendente = v === 'desc'
      else c.orden.push({ nombre: s.nombre, descendente: v === 'desc' })
    })
  }
  const operadores = (f: FiltroConsulta) => operadoresDeCampo(f.total === 'contar' ? 'entero' : f.total === 'sumar' || f.total === 'promedio' ? 'decimal' : columna(f.de, f.campo)?.tipo)
  function enFiltro(f: FiltroConsulta, v: Partial<FiltroConsulta>) {
    cambiar(() => {
      Object.assign(f, v)
      if (!f.total) delete f.total
      const l = operadores(f)
      if (!l.some(([k]) => k === f.operador)) f.operador = l[0][0]
    }, 'total' in v || 'de' in v ? '' : 'filtro')
  }
  function anadirFiltro() {
    const f = c.fuentes[0]
    const k = columnasDe(f)[0]
    cambiar((c) => c.filtros.push({ de: f.id, campo: k.nombre, operador: operadoresDeCampo(k.tipo)[0][0], valor: '' }))
  }
  const enUnion = (f: FuenteConsulta, v: Partial<NonNullable<FuenteConsulta['union']>>) => cambiar(() => Object.assign(f.union!, v))

  function renombrar(e: Event & { currentTarget: HTMLInputElement }) {
    const fallo = ide.renombrarConsulta(c, e.currentTarget.value.trim())
    if (!fallo) return
    e.currentTarget.value = c.nombre
    notar(fallo, 'error')
  }

  // ---- Vista previa ----

  let previa = $state.raw<{ columnas: Columna[]; filas: Fila[] } | null>(null)
  let error = $state('')
  let turno = 0
  $effect(() => {
    const q = $state.snapshot(c) as Consulta
    void ide.refresco
    const mio = ++turno
    if (!q.campos.length) return void untrack(() => { previa = null; error = '' })
    const reloj = setTimeout(async () => {
      try {
        const r = await invoke<{ columnas: Columna[]; filas: Fila[] }>('consulta_probar', { consulta: q })
        if (mio === turno) (previa = r), (error = '')
      } catch (e) {
        if (mio === turno) error = mensajeError(e)
      }
    }, 300)
    return () => clearTimeout(reloj)
  })
  const fallo = $derived(error || ide.fallosConsultas[c.id])
  const numerica = (k: Columna) => k.tipo === 'entero' || k.tipo === 'decimal'
</script>

{#snippet campos(con: boolean)}
  {#each c.fuentes as f (f.id)}<optgroup label={nombreFuente(c, f.id)}>{#each columnasDe(f) as k (k.nombre)}{#if con || k.tipo !== 'otro'}<option value={clave(f.id, k.nombre)}>{k.nombre}</option>{/if}{/each}</optgroup>{/each}
{/snippet}

<div class="editor">
  <header>
    <Icono nombre="consulta" medida={20} />
    <input class="campo titulo" id="consulta-nombre" aria-label="Nombre de la consulta" value={c.nombre} onchange={renombrar} />
    <select class="campo anadir" aria-label="Añadir una tabla" value="" onchange={(e) => { const t = e.currentTarget.value; e.currentTarget.value = ''; if (t) cambiar((c) => agregarFuente(c, t, ide.tablas)) }}>
      <option value="">Añadir una tabla…</option>{#each ide.propias as t (t.nombre)}<option>{t.nombre}</option>{/each}
    </select>
    <span class="hueco"></span>
    <button class="btn" disabled={!!fallo || !previa} onclick={() => (ide.creandoInforme = { tabla: c.nombre })}><Icono nombre="reporte" />Crear informe</button>
    <button class="btn" disabled={!!fallo || !previa} onclick={async () => { await ide.sincronizar(); ide.exportando = { tabla: c.nombre } }}>Exportar…</button>
  </header>

  {#if !c.fuentes.length}
    <p class="vacio">Añade la tabla de la que salen los datos. Si añades otra relacionada, se unen solas.</p>
  {:else}
    <div class="fuentes">
      {#each c.fuentes as f, i (f.id)}
        <section aria-label={nombreFuente(c, f.id)}>
          <h3><Icono nombre="tabla" medida={14} />{nombreFuente(c, f.id)}<button class="cerrar" title="Quitar esta tabla" aria-label="Quitar la tabla {nombreFuente(c, f.id)}" onclick={() => cambiar((c) => quitarFuente(c, f.id, ide.tablas))}>×</button></h3>
          <div class="campos">
            {#each columnasDe(f) as k (k.nombre)}
              <label><input type="checkbox" checked={!!esta(f, k)} onchange={() => marcar(f, k)} /><Icono nombre={iconoCampo(k)} medida={13} /><span>{k.nombre}</span></label>
            {:else}<p class="error">Esta tabla ya no existe.</p>{/each}
          </div>
          {#if i > 0 && f.union}
            <div class="union">
              <select class="campo" aria-label="Campo de {f.tabla} que la une" aria-invalid={!f.union.campo} value={f.union.campo} onchange={(e) => enUnion(f, { campo: e.currentTarget.value })}>
                <option value="">Campo de esta tabla…</option>{#each columnasDe(f) as k (k.nombre)}<option>{k.nombre}</option>{/each}
              </select>
              <span>es igual que</span>
              <select class="campo" aria-label="Campo con el que se une {f.tabla}" aria-invalid={!f.union.con_campo} value={f.union.con_campo ? clave(f.union.con, f.union.con_campo) : ''} onchange={(e) => { const { de, campo } = partir(e.currentTarget.value); enUnion(f, { con: de, con_campo: campo }) }}>
                <option value="">Campo de otra…</option>
                {#each c.fuentes.slice(0, i) as o (o.id)}<optgroup label={nombreFuente(c, o.id)}>{#each columnasDe(o) as k (k.nombre)}<option value={clave(o.id, k.nombre)}>{k.nombre}</option>{/each}</optgroup>{/each}
              </select>
              <label title="Si se marca, no desaparecen los registros de las tablas anteriores que no tengan nada en esta."><input type="checkbox" checked={f.union.todos} onchange={(e) => enUnion(f, { todos: e.currentTarget.checked })} />También los que no tengan pareja</label>
            </div>
          {/if}
        </section>
      {/each}
    </div>

    <div class="partes">
      <section>
        <h3>Columnas del resultado</h3>
        {#if c.campos.length}
          <table>
            <thead><tr><th>Sale de</th><th>Se llama</th><th>Se calcula</th><th>Orden</th><th></th></tr></thead>
            <tbody>
              {#each c.campos as s, i (s.de + s.campo + s.total + s.nombre)}
                {const k = $derived(columna(s.de, s.campo))}
                <tr>
                  <td>{s.campo ? `${nombreFuente(c, s.de)}.${s.campo}` : 'Todos los registros'}</td>
                  <td><input class="campo" aria-label="Nombre de la columna {i + 1}" value={s.nombre} onchange={(e) => nombrar(s, e)} /></td>
                  <td>
                    <select class="campo" aria-label="Cálculo de {s.nombre}" value={s.total ?? (s.periodo ? `p:${s.periodo}` : '')} onchange={(e) => calcular(s, e.currentTarget.value)}>
                      {#if s.campo}<option value="">{conTotales(c) ? 'Agrupar por él' : 'Tal cual'}</option>{/if}
                      {#each s.campo ? calculosDe(k?.tipo) : CALCULOS.slice(0, 1) as [v, t] (v)}<option value={v}>{t}</option>{/each}
                      {#if k?.tipo.startsWith('fecha')}{#each PERIODOS as [v, t] (v)}<option value="p:{v}">{t}</option>{/each}{/if}
                    </select>
                  </td>
                  <td>
                    <select class="campo" aria-label="Orden de {s.nombre}" value={((o) => (o ? (o.descendente ? 'desc' : 'asc') : ''))(c.orden.find((o) => o.nombre === s.nombre))} onchange={(e) => ordenar(s, e.currentTarget.value)}>
                      <option value="">—</option><option value="asc">De menor a mayor</option><option value="desc">De mayor a menor</option>
                    </select>
                  </td>
                  <td class="botones">
                    <button aria-label="Subir {s.nombre}" title="Antes" disabled={i === 0} onclick={() => mover(i, -1)}><Icono nombre="arriba" medida={13} /></button>
                    <button aria-label="Bajar {s.nombre}" title="Después" disabled={i === c.campos.length - 1} onclick={() => mover(i, 1)}><Icono nombre="abajo" medida={13} /></button>
                    <button aria-label="Quitar {s.nombre}" title="Quitar" onclick={() => cambiar((c) => quitarSalida(c, s))}><Icono nombre="cerrar" medida={12} /></button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}<p>Marca arriba los campos que quieres ver.</p>{/if}
        <button class="mas" onclick={() => cambiar((c) => agregarSalida(c, c.fuentes[0].id, '', { total: 'contar' }))}><Icono nombre="mas" medida={12} />Contar registros</button>
      </section>

      <section>
        <h3>Solo los registros en los que…</h3>
        {#if c.filtros.length > 1}
          <select class="campo" aria-label="Cuántos filtros deben cumplirse" value={c.alguna ? 'alguna' : 'todas'} onchange={(e) => { const v = e.currentTarget.value === 'alguna'; cambiar((c) => (c.alguna = v)) }}><option value="todas">Se cumplen todos</option><option value="alguna">Se cumple alguno</option></select>
        {/if}
        {#each c.filtros as f, i (i)}
          {const k = $derived(columna(f.de, f.campo))}
          <div class="uno">
            <select class="campo" aria-label="Campo del filtro {i + 1}" value={clave(f.de, f.campo)} onchange={(e) => enFiltro(f, { ...partir(e.currentTarget.value), total: undefined })}>{@render campos(true)}</select>
            {#if conTotales(c)}
              <select class="campo" aria-label="Cálculo del filtro {i + 1}" value={f.total ?? ''} onchange={(e) => enFiltro(f, { total: (e.currentTarget.value || undefined) as Calculo })}><option value="">cada registro</option>{#each calculosDe(k?.tipo) as [v, t] (v)}<option value={v}>{t} del grupo</option>{/each}</select>
            {/if}
            <select class="campo" aria-label="Comparación del filtro {i + 1}" value={f.operador} onchange={(e) => enFiltro(f, { operador: e.currentTarget.value as Operador })}>{#each operadores(f) as [v, t] (v)}<option value={v}>{t}</option>{/each}</select>
            {#if llevaValor(f.operador)}<input class="campo" aria-label="Valor del filtro {i + 1}" data-vacia={f.valor ? undefined : ''} type={!f.total && k?.tipo.startsWith('fecha') ? 'date' : 'text'} value={f.valor} oninput={(e) => enFiltro(f, { valor: e.currentTarget.value })} />{/if}
            <button aria-label="Quitar el filtro {i + 1}" title="Quitar" onclick={() => cambiar((c) => c.filtros.splice(i, 1))}><Icono nombre="cerrar" medida={12} /></button>
          </div>
        {/each}
        <button class="mas" onclick={anadirFiltro}><Icono nombre="mas" medida={12} />Añadir filtro</button>
        <div class="opciones">
          <label><input type="checkbox" checked={c.distintos} onchange={(e) => { const v = e.currentTarget.checked; cambiar((c) => (c.distintos = v)) }} />Sin filas repetidas</label>
          <label>Solo los primeros<input class="campo" type="number" min="0" aria-label="Cantidad de registros" placeholder="todos" value={c.limite || ''} onchange={(e) => { const n = Math.max(0, Math.trunc(Number(e.currentTarget.value)) || 0); cambiar((c) => (c.limite = n)) }} /></label>
        </div>
      </section>
    </div>

    <h3 class="resultado">Resultado{#if previa && !error}<small>{previa.filas.length >= 200 ? 'Primeros 200 registros' : `${previa.filas.length} registros`}</small>{/if}</h3>
    {#if fallo}<p class="error" role="alert">{fallo}</p>{/if}
    {#if previa}
      <div class={['previa', { vieja: error }]}>
        <table>
          <thead><tr>{#each previa.columnas as k (k.nombre)}<th class={{ num: numerica(k) }}>{k.nombre}</th>{/each}</tr></thead>
          <tbody>{#each previa.filas as f, i (i)}<tr>{#each previa.columnas as k (k.nombre)}<td class={{ num: numerica(k) }}>{mostrar(f[k.nombre], k.tipo)}</td>{/each}</tr>{/each}</tbody>
        </table>
      </div>
      <p>La consulta se guarda sola y se usa como una tabla: en tablas de datos, gráficos, informes y acciones.</p>
    {/if}
  {/if}
</div>

<style>
  .editor { height: 100%; padding: 20px 24px; overflow: auto; }
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
  .titulo { width: 260px; font-size: 16px; font-weight: 500; }
  .anadir { width: 200px; }
  .hueco { flex: 1; }
  h3 { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 14px; font-weight: 700; }
  h3 small { color: var(--tenue); font-weight: 400; }
  .fuentes { display: flex; flex-wrap: wrap; align-items: stretch; gap: 12px; margin-bottom: 20px; }
  .fuentes section { display: flex; flex-direction: column; width: 232px; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  .fuentes h3 { margin: 0; padding: 4px 4px 4px 10px; border-bottom: 1px solid var(--linea); background: var(--resalte); }
  .fuentes .cerrar { width: 24px; height: 24px; margin-left: auto; font-size: 16px; }
  .campos { flex: 1; max-height: 190px; padding: 6px; overflow: auto; }
  label { display: flex; align-items: center; gap: 6px; }
  .campos label { height: 24px; padding: 0 4px; border-radius: 3px; font-size: 13px; cursor: pointer; }
  .campos label:hover { background: var(--resalte); }
  .campos span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .union { display: grid; gap: 4px; padding: 8px; border-top: 1px solid var(--linea); font-size: 12.5px; }
  .union span { color: var(--tenue); text-align: center; }
  .partes { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 24px; }
  .partes section { min-width: 0; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 4px 6px; border-bottom: 1px solid var(--linea); color: var(--tenue); font-weight: 500; font-size: 13px; text-align: left; white-space: nowrap; }
  td { padding: 3px 6px; border-bottom: 1px solid var(--linea); font-size: 13px; }
  .campo { min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
  .botones { white-space: nowrap; }
  .botones button, .uno button, .mas { display: inline-flex; align-items: center; gap: 4px; padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .botones button:hover:not(:disabled), .uno button:hover, .mas:hover { background: var(--resalte); }
  .botones button:disabled { opacity: 0.3; }
  .mas { margin-top: 6px; color: var(--acento); font-size: 13px; }
  .uno { display: flex; gap: 4px; margin-top: 6px; }
  .uno .campo { flex: 1; min-width: 0; }
  .opciones { display: flex; flex-wrap: wrap; align-items: center; gap: 20px; margin-top: 14px; }
  .opciones .campo { width: 90px; }
  .resultado { margin: 24px 0 8px; }
  .previa { max-height: 320px; margin-bottom: 8px; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  .previa.vieja { opacity: 0.45; }
  .previa th { position: sticky; top: 0; background: var(--fondo); }
  .previa td { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  p { color: var(--tenue); font-size: 13px; }
  p.error { margin-bottom: 8px; color: var(--error); }
  .vacio { padding: 40px; text-align: center; }
</style>
