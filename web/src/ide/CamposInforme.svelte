<script lang="ts">
  // Caja de herramientas de los informes: elementos, campos de la tabla y de sus relacionadas, y campos especiales.
  import Icono from '../nucleo/Icono.svelte'
  import { ide, type Arrastre } from './estado.svelte'
  import { datosDe, PIEZAS_INFORME } from './informes'

  let { alArrastrar, alColocar }: { alArrastrar: (e: PointerEvent, d: Arrastre) => void; alColocar: (d: Arrastre) => void } = $props()
  const r = $derived(ide.informe!)
  let buscar = $state('')
  let cerradas = $state<string[]>([])
  const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const ICONO: Record<string, string> = { texto: 'solo_texto', texto_largo: 'texto_largo', entero: 'solo_numeros', decimal: 'solo_numeros', booleano: 'casilla', fecha: 'fecha', fecha_hora: 'fecha_hora' }

  const grupos = $derived.by(() => {
    const { propios, ajenos } = datosDe(r, ide.tablas)
    const campo = (nombre: string, tipo: string, relacion?: string) => ({ clave: relacion ? `${nombre}.${relacion}` : nombre, nombre: relacion ?? nombre, icono: ICONO[tipo] ?? 'texto', dato: { que: 'dato', campo: nombre, relacion } as Arrastre })
    return [
      ...(propios.length ? [{ titulo: `Campos de ${r.tabla}`, piezas: propios.map((c) => campo(c.nombre, c.tipo)) }] : []),
      ...ajenos.map((a) => ({ titulo: `${a.tabla} (por ${a.campo})`, piezas: a.campos.map((c) => campo(a.campo, c.tipo, c.nombre)) })),
      ...(r.parametros.length ? [{ titulo: 'Datos que se piden', piezas: r.parametros.map((p) => ({ clave: `p-${p.nombre}`, nombre: p.nombre, icono: 'ayuda', dato: { que: 'cita', cita: p.nombre } as Arrastre })) }] : []),
      ...PIEZAS_INFORME.map((g) => ({ titulo: g.categoria, piezas: g.piezas.map((p) => ({ clave: p.id, nombre: p.nombre, icono: p.icono, dato: { que: 'elemento', pieza: p.id } as Arrastre })) })),
    ].map((g) => ({ ...g, piezas: g.piezas.filter((p) => llano(p.nombre).includes(llano(buscar.trim()))) })).filter((g) => g.piezas.length)
  })
</script>

<div class="caja">
  <input class="campo" type="search" placeholder="Buscar" aria-label="Buscar en los campos" bind:value={buscar} />
  <div class="lista">
    {#if !r.tabla}<p>Elige la tabla del informe en sus propiedades.</p>{/if}
    {#each grupos as g (g.titulo)}
      {const abierta = $derived(!!buscar.trim() || !cerradas.includes(g.titulo))}
      <button class="categoria" aria-expanded={abierta} onclick={() => (cerradas = abierta ? [...cerradas, g.titulo] : cerradas.filter((c) => c !== g.titulo))}><span>{abierta ? '▾' : '▸'}</span>{g.titulo}</button>
      {#if abierta}
        {#each g.piezas as p (p.clave)}
          <button class="pieza" data-pieza={p.clave} disabled={ide.previa} onpointerdown={(e) => alArrastrar(e, p.dato)} ondblclick={() => alColocar(p.dato)}
            onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); alColocar(p.dato) } }}><Icono nombre={p.icono} />{p.nombre}</button>
        {/each}
      {/if}
    {:else}<p>Nada coincide.</p>{/each}
  </div>
</div>

<style>
  .caja { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; }
  .campo { flex: none; width: calc(100% - 12px); min-height: 28px; margin: 6px; padding: 2px 8px; }
  .lista { flex: 1; min-height: 0; overflow: auto; }
  .categoria { display: flex; gap: 4px; width: 100%; padding: 4px 6px; border: 0; background: var(--fondo); font-weight: 700; text-align: left; cursor: pointer; }
  .categoria span { flex: none; width: 12px; color: var(--tenue); }
  .pieza { display: flex; align-items: center; gap: 8px; width: 100%; height: 26px; padding: 0 8px 0 20px; border: 0; background: none; text-align: left; white-space: nowrap; }
  .pieza:not(:disabled) { cursor: grab; }
  .pieza:hover:not(:disabled) { background: var(--resalte); }
  .pieza:disabled { opacity: 0.5; }
  p { padding: 8px 12px; color: var(--tenue); }
</style>
