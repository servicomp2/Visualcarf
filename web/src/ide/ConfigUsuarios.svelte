<script lang="ts">
  import { preguntar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { nuevoId, type Permiso, type Rol } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  const p = $derived(ide.proyecto!)
  const roles = $derived(p.roles ?? [])
  let elegido = $state(0)
  const rol = $derived<Rol | undefined>(roles[Math.min(elegido, roles.length - 1)])
  const PERMISOS: [Permiso, string][] = [['ver', 'Ver'], ['crear', 'Crear'], ['cambiar', 'Cambiar'], ['eliminar', 'Eliminar']]
  const TODOS = PERMISOS.map(([k]) => k)

  async function activar(e: Event & { currentTarget: HTMLInputElement }) {
    const caja = e.currentTarget
    if (caja.checked) return ide.cambiar(() => (p.roles = [{ id: nuevoId(), nombre: 'Empleado', formularios: {}, informes: {} }]))
    if (await preguntar('Dejar de pedir usuario', 'Se quitarán los roles y sus permisos. Cualquiera podrá abrir la aplicación.', 'Quitar', true)) ide.cambiar(() => delete p.roles)
    else caja.checked = true
  }
  function anadir() {
    ide.cambiar(() => p.roles!.push({ id: nuevoId(), nombre: `Rol ${roles.length + 1}`, formularios: {}, informes: {} }))
    elegido = roles.length - 1
  }
  const de = (r: Rol, id: string) => r.formularios[id] ?? TODOS
  function permitir(id: string, k: Permiso, si: boolean) {
    const antes = de(rol!, id)
    // Sin ver una pantalla no se puede hacer nada en ella.
    const l = k === 'ver' && !si ? [] : TODOS.filter((q) => (q === k ? si : antes.includes(q) || (si && q === 'ver')))
    ide.cambiar(() => {
      if (l.length === TODOS.length) delete rol!.formularios[id]
      else rol!.formularios[id] = l
    })
  }
  async function quitar() {
    if (!(await preguntar(`Quitar «${rol!.nombre}»`, 'Quien tenga este rol no podrá abrir ninguna pantalla hasta que se le asigne otro.', 'Quitar', true))) return
    const id = rol!.id
    ide.cambiar(() => (p.roles = p.roles!.filter((r) => r.id !== id)))
    elegido = 0
  }
</script>

<label class="marca"><input type="checkbox" id="con-usuarios" checked={roles.length > 0} disabled={!p.conexion} onchange={activar} />Pedir usuario y contraseña al abrir la aplicación</label>
{#if !roles.length}
  <p>Cada persona entra con su usuario y solo ve lo que le permite su rol. La primera vez que se abra la aplicación, pedirá crear el usuario que la administra.</p>
{:else}
  <p>El rol «Administrador» siempre existe y puede con todo. Los usuarios se crean dentro de la aplicación, con la acción «Administrar los usuarios».</p>
  <div class="roles">
    <select class="campo" aria-label="Rol" value={Math.min(elegido, roles.length - 1)} onchange={(e) => (elegido = Number(e.currentTarget.value))}>{#each roles as r, i (r.id)}<option value={i}>{r.nombre}</option>{/each}</select>
    <button class="btn" onclick={anadir}><Icono nombre="mas" />Rol nuevo</button>
    <button class="btn" disabled={roles.length < 2} onclick={quitar}>Quitar</button>
  </div>
  {#if rol}
    <label class="nombre">Nombre del rol<input class="campo" value={rol.nombre} onchange={(e) => { const n = e.currentTarget.value.trim(); if (n) ide.cambiar(() => (rol.nombre = n)); e.currentTarget.value = rol.nombre }} /></label>
    <table>
      <thead><tr><th>Formulario</th>{#each PERMISOS as [k, t] (k)}<th>{t}</th>{/each}</tr></thead>
      <tbody>
        {#each p.formularios as f (f.id)}
          <tr><td>{f.titulo} <small>{f.nombre}</small></td>
            {#each PERMISOS as [k, t] (k)}<td class="c">{#if k === 'ver' || f.tabla || f.controles.some((c) => c.editable)}<input type="checkbox" aria-label="{t}: {f.nombre}" checked={de(rol, f.id).includes(k)} onchange={(e) => permitir(f.id, k, e.currentTarget.checked)} />{/if}</td>{/each}
          </tr>
        {/each}
        {#each p.informes ?? [] as i (i.id)}
          <tr><td>{i.titulo ?? i.nombre} <small>Informe</small></td>
            <td class="c"><input type="checkbox" aria-label="Ver: {i.nombre}" checked={rol.informes[i.id] !== false} onchange={(e) => { const si = e.currentTarget.checked; ide.cambiar(() => { if (si) delete rol.informes[i.id]; else rol.informes[i.id] = false }) }} /></td><td></td><td></td><td></td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/if}

<style>
  .marca { display: flex; align-items: center; gap: 8px; font-weight: 500; }
  p { color: var(--tenue); font-size: 13px; }
  .roles { display: flex; gap: 8px; }
  .roles .campo { flex: 1; }
  .nombre { display: grid; gap: 4px; font-weight: 500; }
  .nombre input { font-weight: 400; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 5px 6px; border-bottom: 1px solid var(--linea); text-align: left; font-weight: 400; }
  th { color: var(--tenue); font-size: 13px; }
  th:not(:first-child), .c { width: 70px; text-align: center; }
  small { color: var(--tenue); }
</style>
