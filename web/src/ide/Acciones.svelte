<script lang="ts">
  import { mover, type Ruta, type Sitio } from '../nucleo/acciones'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import type { Accion } from '../nucleo/modelo'
  import { rutinaDe } from '../nucleo/codigo/eventos'
  import { ide, type DeEvento } from './estado.svelte'
  import { rutinaLlamada } from './escritura'
  import { depuracion } from './depuracion.svelte'
  import ListaAcciones from './ListaAcciones.svelte'

  /** `alCambiar` recibe la lista entera ya cambiada. */
  let { acciones, alCambiar, titulo = 'Acciones', lugar }: { acciones: Accion[]; alCambiar: (a: Accion[]) => void; titulo?: string; lugar?: Omit<Sitio, 'n'> } = $props()
  const parada = $derived.by(() => {
    const s = depuracion.donde
    const si = !!s && !!lugar && s.formulario === lugar.formulario && s.procedimiento === lugar.procedimiento && s.control === lugar.control && s.elemento === lugar.elemento && s.evento === lugar.evento
    return si ? s.n : ''
  })
  let grande = $state(false)
  /** El evento al que pertenecen, si se le puede escribir código. */
  const suyo = $derived.by<DeEvento | null>(() => {
    const formulario = ide.conCodigo && lugar?.formulario && !lugar.elemento ? ide.proyecto!.formularios.find((f) => f.id === lugar.formulario) : undefined
    const control = lugar?.control ? formulario?.controles.find((c) => c.id === lugar.control) : undefined
    return formulario && lugar?.evento && (control || !lugar.control) && rutinaDe(lugar.evento, control) ? { formulario, control, evento: lugar.evento } : null
  })
  const escrito = $derived(!!suyo?.formulario.codigo && !!rutinaLlamada(suyo.formulario.codigo, rutinaDe(suyo.evento, suyo.control)))

  function editar(cambio: (raiz: Accion[]) => void) {
    const copia = $state.snapshot(acciones) as Accion[]
    cambio(copia)
    alCambiar(copia)
  }
  const alMover = (ruta: Ruta, d: 1 | -1) => editar((raiz) => mover(raiz, ruta, d))
</script>

{#snippet lista()}
  <ListaAcciones lista={acciones} ruta={[]} {editar} {alMover} {parada} />
{/snippet}

<div class="acciones">
  {#if acciones.length}<button type="button" class="ampliar" onclick={() => (grande = true)}><Icono nombre="editar" medida={14} />Editar en una ventana</button>{/if}
  {#if !grande}{@render lista()}{/if}
  {#if suyo}
    <div class="codigo">
      <button type="button" class="ampliar" onclick={() => ide.escribirEvento(suyo)}><Icono nombre="codigo" medida={14} />{escrito ? 'Ver su código' : 'Escribir código'}</button>
      {#if acciones.length}<button type="button" class="ampliar" onclick={() => ide.eventoACodigo(suyo)}>Pasar a código</button>{/if}
    </div>
    {#if escrito && acciones.length}<p>Primero se hacen estas acciones y después su código.</p>{/if}
  {/if}
  {#if acciones.length}<p>Se hacen en orden. Si algo falla o se cancela, lo siguiente no se hace.</p>{/if}
</div>
{#if grande}
  <div class="encima">
    <Dialogo {titulo} ancho="860px" alCerrar={() => (grande = false)}>
      <div class="grande">{@render lista()}</div>
      <div class="pie"><button class="btn principal" type="button" onclick={() => (grande = false)}>Listo</button></div>
    </Dialogo>
  </div>
{/if}

<style>
  .acciones { display: grid; gap: 8px; padding: 8px; min-width: 0; }
  .ampliar { justify-self: end; display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border: 0; border-radius: 3px; background: none; color: var(--acento); font-size: 12.5px; cursor: pointer; }
  .ampliar:hover { background: var(--resalte); }
  .codigo { display: flex; flex-wrap: wrap; gap: 4px; }
  .encima { position: relative; z-index: 80; }
  .grande { padding: 16px; min-height: 300px; }
  .pie { position: sticky; bottom: 0; display: flex; justify-content: flex-end; padding: 10px 16px; border-top: 1px solid var(--linea); background: var(--superficie); }
  p { color: var(--tenue); font-size: 12px; }
</style>
