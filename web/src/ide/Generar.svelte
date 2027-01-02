<script lang="ts" module>
  type Formato = 'deb' | 'appimage' | 'programa' | 'exe'
  const OPCIONES = [
    { plataforma: 'linux', nombre: 'Linux (64 bits)', formatos: [
      ['deb', 'Instalador .deb', 'Para Debian, Ubuntu, Linux Mint y derivados. La añade al menú.'],
      ['appimage', 'AppImage', 'Un solo archivo que se abre en casi cualquier Linux, sin instalar.'],
      ['programa', 'Programa suelto', 'Una carpeta con el ejecutable.'],
    ] },
    { plataforma: 'windows', nombre: 'Windows (64 bits)', formatos: [
      ['exe', 'Instalador .exe', 'Un asistente para elegir carpeta y accesos directos. Permite quitarla después.'],
      ['programa', 'Programa suelto', 'Una carpeta con el .exe y lo que necesita.'],
    ] },
  ] as const satisfies { plataforma: string; nombre: string; formatos: readonly (readonly [Formato, string, string])[] }[]
  // Lo elegido vale mientras VisualCarf esté abierto.
  const elegidos = $state<Record<string, boolean>>({})
  let ultima = ''
</script>

<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { conPrograma } from '../nucleo/codigo/proyecto'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { aArchivo, type Paquete } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  let { alCerrar }: { alCerrar: () => void } = $props()
  let carpeta = $state(ultima)
  let error = $state('')
  let ocupado = $state(false)
  let hechos = $state<{ ruta: string; bytes: number }[]>([])
  const mb = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
  const q = $derived(ide.proyecto!.paquete ?? {})
  const va = (p: string, f: string) => elegidos[`${p}.${f}`] !== false
  const alguno = $derived(OPCIONES.some((o) => o.formatos.some(([f]) => va(o.plataforma, f))))
  const CATEGORIAS = [['Office', 'Oficina'], ['Finance', 'Finanzas'], ['Education', 'Educación'], ['Development', 'Programación'], ['Graphics', 'Gráficos'], ['AudioVideo', 'Sonido y vídeo'], ['Network', 'Internet'], ['Science', 'Ciencia'], ['Utility', 'Accesorios']]

  function poner(clave: keyof Paquete, v: string) {
    ide.cambiar(() => {
      const nuevo = { ...q, [clave]: v.trim() || undefined }
      ide.proyecto!.paquete = Object.values(nuevo).some(Boolean) ? nuevo : undefined
    })
  }
  async function buscar() {
    carpeta = (await invoke<string | null>('elegir_carpeta', { titulo: 'Dónde dejar la aplicación' })) ?? carpeta
  }
  async function generar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    hechos = []
    ocupado = true
    ultima = carpeta
    try {
      // Los datos del instalador forman parte del proyecto.
      if (ide.sucio && !(await ide.guardar())) return
      const proyecto = conPrograma($state.snapshot(ide.proyecto) as NonNullable<typeof ide.proyecto>, ide.tablas)
      for (const o of OPCIONES) {
        const formatos = o.formatos.map(([f]) => f).filter((f) => va(o.plataforma, f))
        if (formatos.length) hechos.push(...(await invoke<typeof hechos>('exportar', { carpeta, archivo: aArchivo(proyecto.nombre), plataforma: o.plataforma, proyecto, formatos })))
      }
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
</script>

<Dialogo titulo="Generar aplicación" ancho="680px" {alCerrar}>
  <form onsubmit={generar}>
    <div class="plataformas">
      {#each OPCIONES as o (o.plataforma)}
        <fieldset>
          <legend>{o.nombre}</legend>
          {#each o.formatos as [f, t, ayuda] (f)}
            <label><input type="checkbox" id="generar-{o.plataforma}-{f}" checked={va(o.plataforma, f)} onchange={(e) => (elegidos[`${o.plataforma}.${f}`] = e.currentTarget.checked)} />{t}<small>{ayuda}</small></label>
          {/each}
        </fieldset>
      {/each}
    </div>
    <details class="paquete">
      <summary>Datos del instalador</summary>
      <div class="datos">
        <label>Autor o empresa<input class="campo" id="paquete-autor" maxlength="80" value={q.autor ?? ''} placeholder={ide.proyecto!.nombre} onchange={(e) => poner('autor', e.currentTarget.value)} /></label>
        <label>Correo<input class="campo" id="paquete-correo" inputmode="email" maxlength="120" value={q.correo ?? ''} onchange={(e) => poner('correo', e.currentTarget.value)} /></label>
        <label>Página web<input class="campo" id="paquete-web" inputmode="url" maxlength="200" placeholder="https://" value={q.web ?? ''} onchange={(e) => poner('web', e.currentTarget.value)} /></label>
        <label>Apartado del menú, en Linux
          <select class="campo" id="paquete-categoria" value={q.categoria ?? 'Office'} onchange={(e) => poner('categoria', e.currentTarget.value)}>{#each CATEGORIAS as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
        </label>
        <label class="ancha">Descripción<textarea class="campo" id="paquete-descripcion" rows="2" maxlength="2000" value={q.descripcion ?? ''} placeholder="La primera línea es el resumen" onchange={(e) => poner('descripcion', e.currentTarget.value)}></textarea></label>
        <label class="ancha">Condiciones de uso<textarea class="campo" id="paquete-condiciones" rows="3" maxlength="60000" value={q.condiciones ?? ''} placeholder="Opcional. El instalador de Windows pedirá aceptarlas" onchange={(e) => poner('condiciones', e.currentTarget.value)}></textarea></label>
        <p class="ancha">El nombre, la versión y el icono se ponen en <b>Proyecto > Propiedades de la aplicación</b>. Ahora: {ide.proyecto!.nombre} {ide.proyecto!.version}.</p>
      </div>
    </details>
    <label class="carpeta">Guardar en
      <span><input class="campo" id="carpeta-salida" bind:value={carpeta} required /><button type="button" class="btn" onclick={buscar}>Elegir…</button></span>
    </label>
    {#if ide.proyecto?.conexion?.motor === 'sqlite'}
      <p>Cada equipo empezará con su propia base de datos vacía. Los registros de prueba no se incluyen.</p>
    {:else}
      <p>La primera vez, la aplicación pedirá la contraseña del servidor. No se incluye en el ejecutable.</p>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#each hechos as h (h.ruta)}
      <p class="hecho"><b>{mb.format(h.bytes / 1048576)} MB</b> {h.ruta}</p>
    {/each}
    {#if hechos.some((h) => h.ruta.endsWith('.AppImage')) && navigator.userAgent.includes('Windows')}
      <p>Windows no guarda el permiso de ejecución. En Linux, haz clic derecho en el AppImage y marca <b>Permitir ejecutar como un programa</b>.</p>
    {/if}
    <div class="botones">
      {#if hechos.length && !ocupado}<button type="button" class="btn" onclick={() => invoke('carpeta_abrir', { carpeta }).catch((e) => (error = mensajeError(e)))}>Abrir la carpeta</button>{/if}
      <button class="btn principal" disabled={ocupado || !alguno}>{ocupado ? 'Generando…' : 'Generar'}</button>
    </div>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 16px; padding: 20px; }
  .plataformas { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  fieldset { display: grid; align-content: start; gap: 10px; margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 8px; font-weight: 500; }
  fieldset label { display: grid; grid-template-columns: auto 1fr; gap: 0 7px; }
  fieldset small { grid-column: 2; color: var(--tenue); }
  .paquete { border: 1px solid var(--linea); border-radius: var(--radio); }
  summary { padding: 8px 12px; font-weight: 500; cursor: pointer; }
  .datos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 4px 12px 12px; }
  .datos label, .carpeta { display: grid; gap: 4px; font-weight: 500; }
  .datos .campo { font-weight: 400; }
  .ancha { grid-column: 1 / -1; }
  .carpeta span { display: flex; gap: 8px; }
  .carpeta input { font-weight: 400; }
  p { color: var(--tenue); }
  .hecho { padding: 10px 12px; border: 1px solid var(--linea); border-radius: var(--radio); color: var(--texto); overflow-wrap: anywhere; user-select: text; }
  .hecho b { color: var(--exito); }
  .botones { display: flex; justify-content: flex-end; gap: 8px; }
</style>
