<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import type { Usuario } from './usuarios'

  let { nombre, primero, alEntrar }: { nombre: string; primero: boolean; alEntrar: (u: Usuario) => Promise<void> } = $props()
  let usuario = $state('')
  let persona = $state('')
  let contrasena = $state('')
  let repetida = $state('')
  let error = $state('')
  let ocupado = $state(false)

  async function entrar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    if (primero && contrasena !== repetida) return void (error = 'Las dos contraseñas no son iguales.')
    ocupado = true
    try {
      const u = primero
        ? await invoke<Usuario>('sesion_crear_primero', { ficha: { id: null, usuario, nombre: persona, rol: 'admin', activo: true, contrasena } })
        : await invoke<Usuario>('sesion_entrar', { usuario, contrasena })
      await alEntrar(u)
    } catch (x) {
      error = mensajeError(x)
      contrasena = repetida = ''
    } finally {
      ocupado = false
    }
  }
</script>

<main>
  <form onsubmit={entrar}>
    <h1>{nombre}</h1>
    <p>{primero ? 'Crea el primer usuario. Podrá administrar a los demás.' : 'Entra con tu usuario.'}</p>
    <label>Usuario<input class="campo" bind:value={usuario} required {@attach enfocar} autocomplete="username" /></label>
    {#if primero}<label>Nombre<input class="campo" bind:value={persona} autocomplete="name" /></label>{/if}
    <label>Contraseña<input class="campo" type="password" bind:value={contrasena} required minlength={primero ? 6 : undefined} autocomplete={primero ? 'new-password' : 'current-password'} /></label>
    {#if primero}<label>Repite la contraseña<input class="campo" type="password" bind:value={repetida} required autocomplete="new-password" /></label>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn principal" disabled={ocupado}>{ocupado ? 'Comprobando…' : primero ? 'Crear y entrar' : 'Entrar'}</button>
  </form>
</main>

<style>
  main { height: 100%; display: grid; place-items: center; padding: 24px; overflow: auto; }
  form { display: grid; gap: 14px; width: min(340px, 100%); }
  h1 { font-size: 22px; }
  p { margin-top: -8px; color: var(--tenue); }
  p.error { margin: 0; color: var(--error); }
  label { display: grid; gap: 4px; font-weight: 500; }
  input { font-weight: 400; }
</style>
