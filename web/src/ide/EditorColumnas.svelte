<script lang="ts">
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { errorDeFormula } from '../nucleo/formula'
  import Icono from '../nucleo/Icono.svelte'
  import type { ColumnaRejilla, Control } from '../nucleo/modelo'
  import { relacionDe } from '../nucleo/generador'
  import { aTitulo } from '../nucleo/modelo'
  import EditorFormula from './EditorFormula.svelte'
  import { ide } from './estado.svelte'

  let { control: c, alCerrar }: { control: Control; alCerrar: () => void } = $props()
  const tabla = $derived(ide.tablas.find((t) => t.nombre === c.tabla))
  const columnas = $derived(c.columnas ?? [])
  let editando = $state<number | null>(null)
  const cambiar = (hacer: (l: ColumnaRejilla[]) => void, grupo = '') => ide.cambiar(() => hacer(c.columnas!), grupo && `${c.id}.${grupo}`)
  const de = (campo: string) => tabla?.columnas.find((k) => k.nombre === campo)
  const quedan = $derived(tabla?.columnas.filter((k) => !columnas.some((q) => q.campo === k.nombre)) ?? [])

  function mover(i: number, d: 1 | -1) {
    cambiar((l) => l.splice(i + d, 0, l.splice(i, 1)[0]))
  }
  function anadir(v: string) {
    if (!v) return
    if (v !== '=') {
      const relacion = relacionDe(de(v)!, ide.tablas)
      return cambiar((l) => l.push({ campo: v, titulo: aTitulo(v), ...(relacion && { relacion }) }))
    }
    let n = 1
    while (columnas.some((k) => k.campo === `calculo${n}`) || de(`calculo${n}`)) n++
    cambiar((l) => l.push({ campo: `calculo${n}`, titulo: 'Cálculo', formula: '=0' }))
    editando = columnas.length - 1
  }
  const relaciones = $derived(columnas.some((k) => k.relacion))
  /** De qué columnas con relación se puede traer un dato: «producto · precio». */
  const origenes = $derived(columnas.filter((k) => k.relacion).flatMap((k) => ide.tablas.find((t) => t.nombre === k.relacion!.tabla)?.columnas.filter((o) => !o.clave).map((o) => [`${k.campo}|${o.nombre}`, `${k.titulo} → ${o.nombre}`] as const) ?? []))
</script>

<div class="encima">
  <Dialogo titulo="{c.nombre}: columnas" ancho="940px" {alCerrar}>
    <div class="cuerpo">
      <table>
        <thead><tr><th></th><th>Campo</th><th>Título</th><th>Ancho</th>{#if relaciones}<th>Mostrar</th>{/if}{#if c.editable}<th>Solo lectura</th><th>Al añadir</th><th>Traer de</th><th>Fórmula</th>{/if}<th></th></tr></thead>
        <tbody>
          {#each columnas as k, i (k.campo)}
            <tr data-columna={k.campo}>
              <td class="orden">
                <button aria-label="Subir {k.campo}" title="Antes" disabled={!i} onclick={() => mover(i, -1)}><Icono nombre="arriba" medida={14} /></button>
                <button aria-label="Bajar {k.campo}" title="Después" disabled={i === columnas.length - 1} onclick={() => mover(i, 1)}><Icono nombre="abajo" medida={14} /></button>
              </td>
              <td>{k.campo}{#if !de(k.campo)}<small>calculada</small>{/if}</td>
              <td><input class="campo" aria-label="Título de {k.campo}" value={k.titulo} oninput={(e) => { const v = e.currentTarget.value; cambiar((l) => (l[i].titulo = v), `t${i}`) }} /></td>
              <td><input class="campo n" aria-label="Ancho de {k.campo}" inputmode="numeric" placeholder="Auto" value={k.ancho ?? ''} onchange={(e) => { const n = Math.round(Number(e.currentTarget.value)); cambiar((l) => { if (n > 0) l[i].ancho = Math.min(2000, Math.max(24, n)); else delete l[i].ancho }); e.currentTarget.value = String(c.columnas![i].ancho ?? '') }} /></td>
              {#if relaciones}
                <td>{#if k.relacion}<select class="campo" aria-label="Qué se lee en {k.campo}" value={k.relacion.mostrar} onchange={(e) => { const v = e.currentTarget.value; cambiar((l) => (l[i].relacion!.mostrar = v)) }}>{#each ide.tablas.find((t) => t.nombre === k.relacion!.tabla)?.columnas ?? [] as o (o.nombre)}<option>{o.nombre}</option>{/each}</select>{/if}</td>
              {/if}
              {#if c.editable}
                <td class="c"><input type="checkbox" aria-label="Solo lectura en {k.campo}" disabled={!!k.formula} checked={!!k.soloLectura || !!k.formula} onchange={(e) => { const v = e.currentTarget.checked; cambiar((l) => (l[i].soloLectura = v || undefined)) }} /></td>
                <td><input class="campo" aria-label="Valor al añadir en {k.campo}" disabled={!!k.formula} value={k.inicial ?? ''} oninput={(e) => { const v = e.currentTarget.value; cambiar((l) => (l[i].inicial = v || undefined), `i${i}`) }} /></td>
                <td><select class="campo" aria-label="Traer {k.campo} de" disabled={!!k.formula} value={k.copiar ? `${k.copiar.columna}|${k.copiar.campo}` : ''} onchange={(e) => { const [columna, campo] = e.currentTarget.value.split('|'); cambiar((l) => (l[i].copiar = campo ? { columna, campo } : undefined)) }}>
                  <option value="">—</option>{#each origenes.filter(([o]) => o.split('|')[0] !== k.campo) as [v, t] (v)}<option value={v}>{t}</option>{/each}</select></td>
                <td><button class="formula" aria-label="Fórmula de {k.campo}" title={k.formula && errorDeFormula(k.formula)} onclick={() => (editando = i)}>{k.formula ?? 'fx'}</button></td>
              {/if}
              <td><button aria-label="Quitar {k.campo}" title="Quitar" onclick={() => cambiar((l) => l.splice(i, 1))}><Icono nombre="cerrar" medida={12} /></button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <select class="campo mas" aria-label="Añadir columna" value="" onchange={(e) => { anadir(e.currentTarget.value); e.currentTarget.value = '' }}>
        <option value="">Añadir columna…</option>{#each quedan as k (k.nombre)}<option>{k.nombre}</option>{/each}{#if c.editable}<option value="=">Columna calculada</option>{/if}
      </select>
      {#if c.editable}<p>«Traer de» copia un dato al elegir en otra columna; por ejemplo, el precio del producto. Una columna calculada que no está en la tabla se ve, pero no se guarda.</p>{/if}
    </div>
    <div class="pie"><button class="btn principal" onclick={alCerrar}>Listo</button></div>
  </Dialogo>
</div>
{#if editando !== null && columnas[editando]}
  <EditorFormula valor={columnas[editando].formula ?? ''} etiqueta={columnas[editando].titulo} campos={[...new Set([...(tabla?.columnas.map((k) => k.nombre) ?? []), ...columnas.map((k) => k.campo)])].filter((n) => n !== columnas[editando!].campo)}
    alCerrar={() => (editando = null)} alAceptar={(v) => { const i = editando!; editando = null; cambiar((l) => { if (v) l[i].formula = v; else if (de(l[i].campo)) delete l[i].formula; else l.splice(i, 1) }) }} />
{/if}

<style>
  .encima { position: relative; z-index: 80; }
  .cuerpo { display: grid; gap: 12px; padding: 16px; overflow: auto; }
  table { border-collapse: collapse; font-size: 13px; }
  th { padding: 4px; color: var(--tenue); font-weight: 500; text-align: left; white-space: nowrap; }
  td { padding: 3px 4px; border-bottom: 1px solid var(--linea); }
  td .campo { width: 100%; min-width: 70px; min-height: 28px; padding: 2px 6px; font-size: 13px; }
  td .n { width: 64px; }
  .orden { white-space: nowrap; }
  .c { text-align: center; }
  small { display: block; color: var(--tenue); }
  td button { padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  td button:hover:not(:disabled) { background: var(--resalte); }
  td button:disabled { opacity: 0.35; }
  .formula { max-width: 170px; overflow: hidden; color: var(--acento); font-family: monospace; text-overflow: ellipsis; white-space: nowrap; }
  .mas { width: 240px; }
  p { color: var(--tenue); font-size: 13px; }
  .pie { display: flex; justify-content: flex-end; padding: 10px 16px; border-top: 1px solid var(--linea); }
</style>
