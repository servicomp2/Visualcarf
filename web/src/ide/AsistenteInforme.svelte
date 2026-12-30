<script lang="ts">
  import { informeDesdeTabla, sugerir, sumables } from '../nucleo/asistenteInforme'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { aTitulo } from '../nucleo/modelo'
  import { crearInforme, PAPELES, type GrupoInforme, type Papel } from '../nucleo/reporte'
  import { ide } from './estado.svelte'
  import { baseInforme, nombreInforme, PERIODOS } from './informes'

  let { tabla: inicial, alCerrar }: { tabla?: string; alCerrar: () => void } = $props()
  // svelte-ignore state_referenced_locally
  let nombre = $state(inicial ?? ide.formulario?.tabla ?? ide.tablas[0]?.nombre ?? '')
  const t = $derived(ide.tablas.find((t) => t.nombre === nombre))
  let titulo = $state('')
  let campos = $state<string[]>([])
  let totales = $state<string[]>([])
  let grupos = $state<{ campo: string; periodo: GrupoInforme['periodo'] }[]>([])
  let papel = $state<Papel>('carta')
  let horizontal = $state(false)

  function elegirTabla(n: string) {
    nombre = n
    const s = t && sugerir(t)
    titulo = aTitulo(n)
    campos = s?.campos ?? []
    totales = s?.totales ?? []
    grupos = []
  }
  // svelte-ignore state_referenced_locally
  elegirTabla(nombre)
  const fecha = (c: string) => ['fecha', 'fecha_hora'].includes(t?.columnas.find((k) => k.nombre === c)?.tipo ?? '')
  const marcar = (l: string[], c: string, si: boolean) => (si ? [...l, c] : l.filter((k) => k !== c))
  function mover(i: number, d: 1 | -1) {
    const l = [...campos]
    ;[l[i], l[i + d]] = [l[i + d], l[i]]
    campos = l
  }
  function crear(blanco: boolean) {
    const id = nombreInforme(ide.proyecto!, t ? baseInforme(t.nombre) : 'infNuevo')
    const s = titulo.trim() || 'Informe'
    ide.anadirInforme(
      blanco || !t
        ? Object.assign(crearInforme(id, s, t?.nombre ?? null), { papel, horizontal })
        : informeDesdeTabla({ nombre: id, titulo: s, tabla: t, campos, grupos: $state.snapshot(grupos), totales: totales.filter((c) => campos.includes(c)), papel, horizontal, acento: ide.proyecto!.tema.acento }, ide.tablas),
    )
    alCerrar()
  }
</script>

<Dialogo titulo="Informe nuevo" ancho="640px" {alCerrar}>
  <form onsubmit={(e) => { e.preventDefault(); if (campos.length) crear(false) }}>
    <div class="par">
      <label>Tabla<select class="campo" value={nombre} onchange={(e) => elegirTabla(e.currentTarget.value)}>{#each ide.tablas as q (q.nombre)}<option>{q.nombre}</option>{:else}<option value="">No hay tablas</option>{/each}</select></label>
      <label>Título<input class="campo" bind:value={titulo} /></label>
    </div>
    {#if t}
      <div class="par">
        <fieldset>
          <legend>Campos</legend>
          <div class="lista">
            {#each campos as c, i (c)}
              <div><label><input type="checkbox" checked onchange={() => (campos = marcar(campos, c, false))} />{aTitulo(c)}</label>
                <button type="button" aria-label="Subir {c}" title="Subir" disabled={!i} onclick={() => mover(i, -1)}><Icono nombre="arriba" medida={12} /></button>
                <button type="button" aria-label="Bajar {c}" title="Bajar" disabled={i === campos.length - 1} onclick={() => mover(i, 1)}><Icono nombre="abajo" medida={12} /></button></div>
            {/each}
            {#each t.columnas.filter((c) => !campos.includes(c.nombre)) as c (c.nombre)}<div><label><input type="checkbox" checked={false} onchange={() => (campos = marcar(campos, c.nombre, true))} />{aTitulo(c.nombre)}</label></div>{/each}
          </div>
        </fieldset>
        <div class="columna">
          <fieldset>
            <legend>Agrupar por</legend>
            {#each grupos as g, i (i)}
              <div class="grupo">
                <select class="campo" aria-label="Agrupar por {i + 1}" value={g.campo} onchange={(e) => (grupos[i] = { campo: e.currentTarget.value, periodo: fecha(e.currentTarget.value) ? 'mes' : null })}>{#each t.columnas.filter((c) => !c.clave) as c (c.nombre)}<option value={c.nombre}>{aTitulo(c.nombre)}</option>{/each}</select>
                {#if fecha(g.campo)}<select class="campo" aria-label="Período {i + 1}" value={g.periodo ?? ''} onchange={(e) => (g.periodo = (e.currentTarget.value || null) as GrupoInforme['periodo'])}>{#each PERIODOS as [k, n] (k)}<option value={k}>{n}</option>{/each}</select>{/if}
                <button type="button" aria-label="Quitar grupo {i + 1}" title="Quitar" onclick={() => (grupos = grupos.filter((_, k) => k !== i))}><Icono nombre="cerrar" medida={12} /></button>
              </div>
            {/each}
            <button type="button" class="mas" onclick={() => { const c = t.columnas.find((c) => !c.clave && !grupos.some((g) => g.campo === c.nombre)); if (c) grupos = [...grupos, { campo: c.nombre, periodo: fecha(c.nombre) ? 'mes' : null }] }}><Icono nombre="mas" medida={12} />Añadir grupo</button>
          </fieldset>
          <fieldset>
            <legend>Totales</legend>
            {#each sumables(t).filter((c) => campos.includes(c)) as c (c)}<label class="linea"><input type="checkbox" checked={totales.includes(c)} onchange={(e) => (totales = marcar(totales, c, e.currentTarget.checked))} />Sumar {aTitulo(c).toLowerCase()}</label>
            {:else}<p>Marca un campo numérico para poder sumarlo.</p>{/each}
          </fieldset>
        </div>
      </div>
    {/if}
    <div class="par">
      <label>Papel<select class="campo" bind:value={papel}>{#each Object.entries(PAPELES) as [k, q] (k)}<option value={k}>{q.nombre}</option>{/each}</select></label>
      <label class="linea abajo"><input type="checkbox" bind:checked={horizontal} />Hoja horizontal</label>
    </div>
    <div class="pie">
      <button type="button" class="btn" onclick={() => crear(true)}>Empezar en blanco</button>
      <button class="btn principal" disabled={!t || !campos.length}>Crear informe</button>
    </div>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 14px; padding: 16px; }
  label { display: grid; gap: 4px; font-weight: 500; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .columna { display: grid; align-content: start; gap: 12px; }
  fieldset { display: grid; align-content: start; gap: 6px; min-width: 0; margin: 0; padding: 8px 10px 10px; border: 1px solid var(--linea); border-radius: var(--radio); }
  legend { padding: 0 4px; font-weight: 500; }
  .lista { max-height: 250px; overflow: auto; }
  .lista div, .grupo { display: flex; align-items: center; gap: 4px; }
  .lista label, .linea { display: flex; flex: 1; align-items: center; gap: 8px; min-height: 26px; font-weight: 400; }
  .abajo { align-self: end; }
  button:not(.btn) { display: inline-flex; align-items: center; gap: 4px; padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  button:not(.btn):hover:not(:disabled) { background: var(--resalte); }
  button:disabled:not(.btn) { opacity: 0.35; }
  .mas { justify-self: start; color: var(--acento); }
  p { color: var(--tenue); font-size: 13px; }
  .pie { display: flex; justify-content: flex-end; gap: 8px; }
</style>
