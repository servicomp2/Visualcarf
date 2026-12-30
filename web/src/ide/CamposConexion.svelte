<script lang="ts">
  import type { Conexion } from '../nucleo/modelo'

  let { conexion = $bindable() }: { conexion: Conexion } = $props()
  const grupo = $props.id()

  const inicial = (motor: string): Conexion =>
    motor === 'postgres'
      ? { motor: 'postgres', servidor: 'localhost', puerto: 5432, base: '', usuario: '', contrasena: '', cifrado: false }
      : { motor: 'sqlite', archivo: 'datos.db' }
</script>

<fieldset>
  <legend>Base de datos</legend>
  <label class="opcion">
    <input type="radio" name={grupo} checked={conexion.motor === 'sqlite'} onchange={() => (conexion = inicial('sqlite'))} />
    <span><b>SQLite</b> En un archivo local. No hay que instalar nada.</span>
  </label>
  <label class="opcion">
    <input type="radio" name={grupo} checked={conexion.motor === 'postgres'} onchange={() => (conexion = inicial('postgres'))} />
    <span><b>PostgreSQL</b> En un servidor, para varios equipos a la vez.</span>
  </label>
</fieldset>
{#if conexion.motor === 'sqlite'}
  <label>Archivo<input class="campo" bind:value={conexion.archivo} required /></label>
{:else}
  <div class="par">
    <label>Servidor<input class="campo" bind:value={conexion.servidor} required /></label>
    <label class="puerto">Puerto<input class="campo" type="number" min="1" max="65535" bind:value={conexion.puerto} required /></label>
  </div>
  <div class="par">
    <label>Base de datos<input class="campo" bind:value={conexion.base} required /></label>
    <label>Usuario<input class="campo" bind:value={conexion.usuario} required autocomplete="off" /></label>
  </div>
  <label>Contraseña<input class="campo" type="password" bind:value={conexion.contrasena} /><small>No se guarda en el proyecto.</small></label>
  <label class="linea"><input type="checkbox" bind:checked={conexion.cifrado} />Exigir conexión cifrada con certificado válido</label>
{/if}

<style>
  fieldset { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 6px; font-weight: 500; }
  label { display: grid; gap: 4px; font-weight: 500; }
  label input { font-weight: 400; }
  .opcion { display: flex; gap: 10px; align-items: baseline; font-weight: 400; }
  .opcion b { display: block; color: var(--texto); font-weight: 500; }
  .opcion span { color: var(--tenue); }
  .linea { display: flex; align-items: center; gap: 8px; font-weight: 400; }
  .par { display: flex; gap: 12px; }
  .par label { flex: 1; min-width: 0; }
  .par .puerto { flex: 0 0 96px; }
  small { color: var(--tenue); font-weight: 400; }
</style>
