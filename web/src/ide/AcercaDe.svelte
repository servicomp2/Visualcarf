<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { actualizar } from './actualizar.svelte'
  import icono from './icono.svg'

  let { alCerrar }: { alCerrar: () => void } = $props()
  const abrir = (que: string) => invoke('acerca_abrir', { que }).catch((e) => notar(mensajeError(e), 'error'))
</script>

<Dialogo titulo="Acerca de" ancho="520px" {alCerrar}>
  <div class="acerca">
    <div class="marca">
      <img src={icono} alt="" width="56" height="56" />
      <div><h3>VisualCarf</h3><p>Crea aplicaciones de escritorio sin programar</p></div>
    </div>
    <dl>
      <dt>Versión</dt><dd>{actualizar.version}</dd>
      <dt>Autor</dt><dd>{actualizar.autor}</dd>
      <dt>Licencia</dt>
      <dd>
        <button class="enlace" onclick={() => abrir('licencia')}>PolyForm Shield 1.0.0: uso gratuito, sin reventa</button>
        <p>Las aplicaciones que crees son tuyas y puedes venderlas.</p>
      </dd>
      <dt>Repositorio</dt><dd><button class="enlace" onclick={() => abrir('repositorio')}>{actualizar.repositorio.replace('https://', '')}</button></dd>
      <dt>Componentes</dt><dd><button class="enlace" onclick={() => abrir('terceros')}>Licencias de terceros</button></dd>
    </dl>
    {#if actualizar.configurada}
      <div class="actualizaciones">
        <label><input type="checkbox" checked={actualizar.automatica} onchange={(e) => actualizar.cambiarAutomatica(e.currentTarget.checked)} />Buscar actualizaciones automáticamente</label>
        <button class="btn" onclick={() => actualizar.buscar()} disabled={actualizar.buscando}>{actualizar.buscando ? 'Buscando…' : 'Buscar ahora'}</button>
      </div>
    {:else}
      <p>Esta copia no se actualiza sola. Para que lo haga, instala VisualCarf con el paquete del repositorio.</p>
    {/if}
  </div>
</Dialogo>

<style>
  .acerca { display: grid; gap: 20px; padding: 20px; user-select: text; }
  .marca { display: flex; align-items: center; gap: 16px; }
  h3 { font-size: 20px; }
  p { color: var(--tenue); font-size: 13px; }
  dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px 20px; margin: 0; }
  dt { color: var(--tenue); }
  dd { margin: 0; overflow-wrap: anywhere; }
  .enlace { padding: 0; border: 0; background: none; color: var(--acento); text-align: left; cursor: pointer; }
  .enlace:hover { text-decoration: underline; }
  .actualizaciones { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 16px; border-top: 1px solid var(--linea); }
  .actualizaciones label { display: flex; align-items: center; gap: 7px; }
</style>
