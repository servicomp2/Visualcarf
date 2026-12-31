<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { ADMINISTRADOR, type Proyecto } from '../nucleo/modelo'
  import { nombreRol, type Usuario } from './usuarios'

  let { proyecto, yo, alCerrar }: { proyecto: Proyecto; yo: Usuario | null; alCerrar: () => void } = $props()
  type Ficha = Omit<Usuario, 'id'> & { id: number | null; contrasena: string }
  let lista = $state.raw<Usuario[] | null>(null)
  let ficha = $state<Ficha | null>(null)
  let error = $state('')
  const roles = $derived([ADMINISTRADOR, ...(proyecto.roles ?? []).map((r) => r.id)])

  async function leer() {
    try {
      lista = await invoke('usuarios_listar')
    } catch (e) {
      error = mensajeError(e)
      lista ??= []
    }
  }
  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    try {
      await invoke('usuarios_guardar', { ficha })
      ficha = null
      notar('Usuario guardado')
      await leer()
    } catch (x) {
      error = mensajeError(x)
    }
  }
  async function eliminar(u: Usuario) {
    if (!(await preguntar('Eliminar usuario', `«${u.usuario}» ya no podrá entrar.`, 'Eliminar', true))) return
    try {
      await invoke('usuarios_eliminar', { id: u.id })
      await leer()
    } catch (x) {
      error = mensajeError(x)
    }
  }
  const nueva = (): Ficha => ({ id: null, usuario: '', nombre: '', rol: roles.at(-1)!, activo: true, contrasena: '' })
  leer()
</script>

<Dialogo titulo="Usuarios" ancho="560px" {alCerrar}>
  <div class="cuerpo">
    {#if ficha}
      <form onsubmit={guardar}>
        <label>Usuario<input class="campo" bind:value={ficha.usuario} required autocomplete="off" /></label>
        <label>Nombre<input class="campo" bind:value={ficha.nombre} autocomplete="off" /></label>
        <label>Rol<select class="campo" bind:value={ficha.rol}>{#each roles as r (r)}<option value={r}>{nombreRol(proyecto, r)}</option>{/each}</select></label>
        <label>{ficha.id === null ? 'Contraseña' : 'Contraseña nueva'}<input class="campo" type="password" bind:value={ficha.contrasena} required={ficha.id === null} placeholder={ficha.id === null ? '' : 'Vacía, se queda la que tiene'} autocomplete="new-password" /></label>
        <label class="linea"><input type="checkbox" bind:checked={ficha.activo} />Puede entrar</label>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <div class="botones"><button type="button" class="btn" onclick={() => { ficha = null; error = '' }}>Cancelar</button><button class="btn principal">Guardar</button></div>
      </form>
    {:else if lista}
      <!-- Hasta que llega la lista no se enseña nada: la ventana crecería y movería los botones. -->
      <table>
        <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th></th></tr></thead>
        <tbody>
          {#each lista as u (u.id)}
            <tr class={{ apagado: !u.activo }}>
              <td>{u.usuario}</td><td>{u.nombre}</td><td>{nombreRol(proyecto, u.rol)}{u.activo ? '' : ' (sin acceso)'}</td>
              <td class="orden"><button class="btn" onclick={() => (ficha = { ...u, contrasena: '' })}>Cambiar</button>{#if u.id !== yo?.id}<button class="btn" onclick={() => eliminar(u)}>Eliminar</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="botones"><button class="btn principal" onclick={() => (ficha = nueva())}>Usuario nuevo</button></div>
    {/if}
  </div>
</Dialogo>

<style>
  .cuerpo { display: grid; gap: 14px; padding: 16px; }
  form { display: grid; gap: 12px; }
  label { display: grid; gap: 4px; font-weight: 500; }
  label :is(input, select) { font-weight: 400; }
  .linea { display: flex; align-items: center; gap: 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 7px 8px; border-bottom: 1px solid var(--linea); text-align: left; }
  .apagado { color: var(--tenue); }
  .botones { display: flex; justify-content: flex-end; gap: 8px; }
  .orden { text-align: right; white-space: nowrap; }
  .orden .btn + .btn { margin-left: 8px; }
  .error { color: var(--error); }
</style>
