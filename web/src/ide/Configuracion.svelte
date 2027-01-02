<script lang="ts" module>
  export type Seccion = 'entorno' | 'disenador' | 'aplicacion' | 'variables' | 'usuarios' | 'conexion' | 'actualizaciones'
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import type { Conexion, Proyecto } from '../nucleo/modelo'
  import { actualizar } from './actualizar.svelte'
  import CamposConexion from './CamposConexion.svelte'
  import ConfigUsuarios from './ConfigUsuarios.svelte'
  import ConfigVariables from './ConfigVariables.svelte'
  import { ide } from './estado.svelte'
  import icono from './icono.svg'
  import { elegirIcono } from './imagen'
  import { pref } from './preferencias.svelte'

  let { seccion, alCerrar }: { seccion: Seccion; alCerrar: () => void } = $props()
  let actual = $state<Seccion>(untrack(() => seccion))
  const p = $derived(ide.proyecto)
  const SECCIONES: { grupo: string; lista: [Seccion, string, string][] }[] = [
    { grupo: 'VisualCarf', lista: [['entorno', 'Entorno', 'ajustes'], ['disenador', 'Diseñador', 'cuadricula'], ['actualizaciones', 'Actualizaciones', 'actualizar']] },
    { grupo: 'Este proyecto', lista: [['aplicacion', 'Aplicación', 'proyecto'], ['variables', 'Variables', 'variable'], ['usuarios', 'Usuarios y permisos', 'usuarios'], ['conexion', 'Base de datos', 'base']] },
  ]

  const deProyecto = (c: Conexion | null | undefined): Conexion => (!c ? { motor: 'sqlite', archivo: 'datos.db' } : c.motor === 'sqlite' ? c : { ...c, contrasena: '' })
  let conexion = $state<Conexion>(untrack(() => deProyecto($state.snapshot(ide.proyecto?.conexion) as Conexion | null)))
  let error = $state('')
  let conectando = $state(false)
  async function conectar(e: SubmitEvent) {
    e.preventDefault()
    conectando = true
    error = ''
    try {
      await ide.cambiarConexion($state.snapshot(conexion) as Conexion)
      notar('Conectado')
      alCerrar()
    } catch (e) {
      error = mensajeError(e)
    } finally {
      conectando = false
    }
  }
  const cambiar = (hacer: (p: Proyecto) => void, grupo = '') => ide.cambiar(() => hacer(ide.proyecto!), grupo)
</script>

{#snippet marca(texto: string, valor: boolean, al: (v: boolean) => void)}
  <label class="marca"><input type="checkbox" checked={valor} onchange={(e) => al(e.currentTarget.checked)} />{texto}</label>
{/snippet}

<Dialogo titulo="Configuración" ancho="860px" {alCerrar}>
  <div class="ajustes">
    <nav aria-label="Secciones">
      {#each SECCIONES as g (g.grupo)}
        {#if p || g.grupo === 'VisualCarf'}
          <h3>{g.grupo}</h3>
          {#each g.lista as [k, t, i] (k)}
            <button aria-current={actual === k ? 'page' : undefined} onclick={() => (actual = k)}><Icono nombre={i} />{t}</button>
          {/each}
        {/if}
      {/each}
    </nav>
    <section>
      {#if actual === 'entorno'}
        <label>Tema de VisualCarf
          <select class="campo" id="pref-modo" bind:value={pref.modo}><option value="claro">Claro</option><option value="oscuro">Oscuro</option><option value="sistema">Como el sistema</option></select>
        </label>
        <label>Color de realce<span class="color"><input type="color" bind:value={pref.acento} /><button class="btn" onclick={() => (pref.acento = '#005961')}>Restablecer</button></span></label>
        <label>Guardar solo
          <select class="campo" bind:value={pref.autoguardar}><option value={0}>Nunca</option><option value={1}>Cada minuto</option><option value={5}>Cada 5 minutos</option><option value={15}>Cada 15 minutos</option></select>
        </label>
        <fieldset>
          <legend>Paneles a la vista</legend>
          {@render marca('Caja de herramientas', pref.herramientas, (v) => (pref.herramientas = v))}
          {@render marca('Explorador del proyecto', pref.explorador, (v) => (pref.explorador = v))}
          {@render marca('Propiedades', pref.propiedades, (v) => (pref.propiedades = v))}
          {@render marca('Descripción de cada propiedad', pref.descripcion, (v) => (pref.descripcion = v))}
        </fieldset>
        <fieldset>
          <legend>Opciones avanzadas</legend>
          {@render marca('Escribir código en los formularios, módulos y clases', pref.codigo, (v) => (pref.codigo = v))}
          {@render marca('Editor de órdenes SQL, en el menú Base de datos', pref.sql, (v) => (pref.sql = v))}
        </fieldset>
      {:else if actual === 'disenador'}
        {@render marca('Mostrar la cuadrícula', pref.mostrarCuadricula, (v) => (pref.mostrarCuadricula = v))}
        {@render marca('Ajustar los controles a la cuadrícula', pref.ajustar, (v) => (pref.ajustar = v))}
        <label>Tamaño de la cuadrícula
          <select class="campo" id="pref-cuadricula" bind:value={pref.cuadricula}>{#each [4, 5, 8, 10, 16, 20] as n (n)}<option value={n}>{n} píxeles</option>{/each}</select>
        </label>
        {@render marca('Guías de alineación al arrastrar', pref.guias, (v) => (pref.guias = v))}
        <p>Mantén pulsada la tecla Alt al arrastrar para mover o estirar píxel a píxel, sin guías.</p>
      {:else if actual === 'actualizaciones'}
        <p>Versión instalada: {actualizar.version}</p>
        {#if actualizar.configurada}
          {@render marca('Buscar actualizaciones automáticamente', actualizar.automatica, (v) => actualizar.cambiarAutomatica(v))}
          <button class="btn" onclick={() => actualizar.buscar()} disabled={actualizar.buscando}>{actualizar.buscando ? 'Buscando…' : 'Buscar ahora'}</button>
        {:else}<p>Esta copia no se actualiza sola. Para que lo haga, instala VisualCarf con el paquete del repositorio.</p>{/if}
      {:else if actual === 'aplicacion' && p}
        <div class="con-icono">
          <img src={p.icono ?? icono} alt="Icono de la aplicación" />
          <div>
            <b>Icono de la aplicación</b>
            <span class="color">
              <button class="btn" onclick={async () => { const i = await elegirIcono(); if (i) cambiar((p) => (p.icono = i)) }}>Elegir…</button>
              {#if p.icono}<button class="btn" onclick={() => cambiar((p) => delete p.icono)}>Quitar</button>{/if}
            </span>
          </div>
        </div>
        <label>Nombre<input class="campo" id="app-nombre" value={p.nombre} maxlength="60" onchange={(e) => {
          const n = e.currentTarget.value.trim()
          if (n) cambiar((p) => (p.nombre = n))
          e.currentTarget.value = p.nombre
        }} /></label>
        <label>Versión<input class="campo" value={p.version} onchange={(e) => { const v = e.currentTarget.value.trim() || '1.0.0'; cambiar((p) => (p.version = v)) }} /></label>
        <label>Formulario de inicio
          <select class="campo" value={p.inicio ?? ''} onchange={(e) => { const v = e.currentTarget.value || null; cambiar((p) => (p.inicio = v)) }}>
            <option value="">El primero del menú</option>{#each p.formularios as f (f.id)}<option value={f.id}>{f.nombre}</option>{/each}
          </select>
        </label>
        <label>Navegación
          <select class="campo" value={p.navegacion ?? 'lateral'} onchange={(e) => { const v = e.currentTarget.value as 'lateral'; cambiar((p) => (p.navegacion = v)) }}>
            <option value="lateral">Lista lateral, si hay varios formularios en el menú</option><option value="ninguna">Ninguna: uso mis menús y botones</option>
          </select>
        </label>
        <label>Icono junto al reloj
          <select class="campo" id="app-bandeja" value={p.bandeja ?? ''} onchange={(e) => { const v = e.currentTarget.value as '' | 'icono'; cambiar((p) => (p.bandeja = v || undefined)) }}>
            <option value="">No</option><option value="icono">Sí, mientras está abierta</option><option value="cerrar">Sí, y al cerrar la ventana sigue ahí</option>
          </select>
        </label>
        <label>Tema
          <select class="campo" value={p.tema.modo} onchange={(e) => { const v = e.currentTarget.value as 'claro'; cambiar((p) => (p.tema.modo = v)) }}>
            <option value="claro">Claro</option><option value="oscuro">Oscuro</option><option value="sistema">Como el sistema</option>
          </select>
        </label>
        <label>Color principal<span class="color"><input type="color" value={p.tema.acento} oninput={(e) => { const v = e.currentTarget.value; cambiar((p) => (p.tema.acento = v), 'acento') }} /></span></label>
      {:else if actual === 'variables' && p}<ConfigVariables />
      {:else if actual === 'usuarios' && p}<ConfigUsuarios />
      {:else if actual === 'conexion'}
        <form onsubmit={conectar}>
          <CamposConexion bind:conexion />
          {#if error}<p class="error" role="alert">{error}</p>{/if}
          <button class="btn principal" disabled={conectando}>{conectando ? 'Conectando…' : 'Conectar'}</button>
        </form>
      {/if}
    </section>
  </div>
</Dialogo>

<style>
  .ajustes { display: grid; grid-template-columns: 200px minmax(0, 1fr); min-height: 440px; }
  nav { padding: 12px 8px; border-right: 1px solid var(--linea); background: var(--fondo); }
  nav h3 { padding: 8px 8px 4px; color: var(--tenue); font-size: 12px; font-weight: 500; }
  nav button { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; padding: 0 8px; border: 0; border-radius: 3px; background: none; text-align: left; cursor: pointer; }
  nav button:hover, nav button[aria-current] { background: var(--resalte); }
  nav button[aria-current] { color: var(--acento); font-weight: 500; }
  section, form { display: grid; align-content: start; gap: 16px; }
  section { padding: 20px; }
  section > label:not(.marca) { display: grid; gap: 4px; font-weight: 500; }
  section > label .campo { font-weight: 400; }
  .marca { display: flex; align-items: center; gap: 8px; }
  fieldset { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 6px; font-weight: 500; }
  .color { display: flex; align-items: center; gap: 8px; }
  input[type='color'] { width: 64px; height: 32px; padding: 2px; border: 1px solid var(--borde); border-radius: var(--radio); background: none; }
  .btn { justify-self: start; }
  form .btn { justify-self: stretch; }
  .con-icono { display: flex; align-items: center; gap: 16px; }
  .con-icono img { width: 64px; height: 64px; object-fit: contain; }
  .con-icono div { display: grid; gap: 6px; }
  .con-icono b { font-weight: 500; }
  p { color: var(--tenue); font-size: 13px; }
  p.error { color: var(--error); }
</style>
