<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { CATALOGO, type Condicion, type Condiciones, type Operador, type Tipo } from '../nucleo/modelo'
  import CampoValor from './CampoValor.svelte'
  import { ide } from './estado.svelte'
  import type { Citas } from './informes'
  import { llevaValor, operadoresDe, operadoresDeCampo, operadoresDeSistema, SISTEMA, tablaDe } from './logica'
  import SelectorDato from './SelectorDato.svelte'

  interface Props {
    condiciones: Condiciones
    alCambiar: (c: Condiciones) => void
    /** Se comparan los campos de esta tabla y no los controles. */
    tabla?: string
    bucles?: string[]
    /** En los informes: lo que se compara y lo que se puede citar en el valor. */
    campos?: { nombre: string; tipo: Tipo }[]
    citas?: Citas
    anadir?: string
  }
  let { condiciones: c, alCambiar, tabla, bucles = [], campos: propios, citas, anadir: rotulo }: Props = $props()
  const controles = $derived((ide.contexto.controles).filter((k) => CATALOGO[k.tipo].dato || k.tipo === 'etiqueta'))
  const deTabla = $derived(tabla !== undefined || propios !== undefined)
  const campos = $derived(propios ?? (tabla === undefined ? [] : (tablaDe(ide.tablas, tabla)?.columnas ?? [])))

  function operadores(dato: string): [Operador, string][] {
    if (deTabla) return operadoresDeCampo(campos.find((k) => k.nombre === dato)?.tipo)
    if (/^\s*=/.test(dato)) return operadoresDe(undefined)
    const n = dato.slice(1)
    const elegido = ide.contexto.controles.find((c) => c.nombre === n.split('.')[0] && c.tabla)
    if (elegido) return operadoresDeCampo(tablaDe(ide.tablas, elegido.tabla!)?.columnas.find((k) => k.nombre === n.split('.')[1])?.tipo)
    if (dato.startsWith('@') && SISTEMA.some(([k]) => k === n)) return operadoresDeSistema(n)
    if (dato.startsWith('@') && n.includes('.')) return operadoresDeCampo(tablaDe(ide.tablas, n.split('.')[0])?.columnas.find((k) => k.nombre === n.split('.')[1])?.tipo)
    return operadoresDe(ide.contexto.controles.find((k) => k.id === dato))
  }
  function en(i: number, v: Partial<Condicion>) {
    const lista = $state.snapshot(c.lista)
    lista[i] = { ...lista[i], ...v }
    // La comparación anterior puede no existir para el dato nuevo.
    const o = operadores(lista[i].control)
    if (!o.some(([k]) => k === lista[i].operador)) lista[i].operador = o[0][0]
    alCambiar({ ...c, lista })
  }
  function anadir() {
    const control = deTabla ? (campos[0]?.nombre ?? '') : (controles[0]?.id ?? '@registro_nuevo')
    alCambiar({ ...c, lista: [...$state.snapshot(c.lista), { control, operador: operadores(control)[0][0], valor: '' }] })
  }
</script>

<div class="condiciones">
  {#if c.lista.length > 1}
    <select class="campo" aria-label="Cuántas deben cumplirse" value={c.unir} onchange={(e) => alCambiar({ ...c, unir: e.currentTarget.value as Condiciones['unir'] })}>
      <option value="todas">Se cumplen todas</option><option value="alguna">Se cumple alguna</option>
    </select>
  {/if}
  {#each c.lista as k, i (i)}
    <div class="una">
      <div class="partes">
        {#if deTabla}
          <select class="campo" aria-label="Campo {i + 1}" value={k.control} onchange={(e) => en(i, { control: e.currentTarget.value })}>
            {#each campos as q (q.nombre)}<option>{q.nombre}</option>{/each}
            {#if !campos.some((q) => q.nombre === k.control)}<option>{k.control}</option>{/if}
          </select>
        {:else}
          <SelectorDato valor={k.control} {controles} {bucles} lectura etiqueta="Dato {i + 1}" alCambiar={(v) => en(i, { control: v })} />
        {/if}
        <select class="campo" aria-label="Comparación {i + 1}" value={k.operador} onchange={(e) => en(i, { operador: e.currentTarget.value as Operador })}>
          {#each operadores(k.control) as [o, t] (o)}<option value={o}>{t}</option>{/each}
        </select>
        {#if llevaValor(k.operador)}<CampoValor valor={k.valor} {bucles} {citas} etiqueta="Valor {i + 1}" placeholder="Valor" alCambiar={(v) => en(i, { valor: v })} />{/if}
      </div>
      <button type="button" title="Quitar la condición" aria-label="Quitar condición {i + 1}" onclick={() => alCambiar({ ...c, lista: $state.snapshot(c.lista).filter((_, n) => n !== i) })}><Icono nombre="cerrar" medida={12} /></button>
    </div>
  {/each}
  <button type="button" class="mas" onclick={anadir}><Icono nombre="mas" medida={12} />{rotulo ?? (deTabla ? 'Solo los que cumplan…' : 'Añadir condición')}</button>
</div>

<style>
  .condiciones { display: grid; gap: 4px; min-width: 0; }
  .una { display: flex; align-items: flex-start; gap: 2px; }
  .partes { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 4px; }
  .partes > :global(*) { flex: 1 1 130px; min-width: 0; }
  button { display: inline-flex; align-items: center; gap: 4px; padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  button:hover { background: var(--resalte); }
  .mas { justify-self: start; color: var(--acento); font-size: 12.5px; }
</style>
