<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { MOTORES } from '../nucleo/modelo'
  import { fechaDeHoy } from '../nucleo/valores'
  import { ide } from './estado.svelte'
  import { cantidad, registros } from './tablas'

  const c = $derived(ide.proyecto!.conexion!)
  let info = $state.raw<{ version: string; bytes: number } | null>(null)
  let ocupado = $state('')

  const megas = new Intl.NumberFormat('es', { maximumFractionDigits: 1 })
  const tamano = (b: number) => (b < 1024 * 1024 ? `${megas.format(b / 1024)} KB` : b < 1024 ** 3 ? `${megas.format(b / 1024 ** 2)} MB` : `${megas.format(b / 1024 ** 3)} GB`)
  const leer = async () => (info = await invoke('base_informacion'))
  $effect(() => {
    void ide.refresco
    leer().catch((e) => notar(mensajeError(e), 'error'))
  })

  async function una(que: string, tarea: () => Promise<unknown>) {
    ocupado = que
    try {
      await tarea()
    } catch (e) {
      await avisar('No se ha podido hacer', mensajeError(e), 'error')
    } finally {
      ocupado = ''
    }
  }
  const copiar = () => una('copia', async () => {
    const ruta = await invoke<string | null>('respaldo_crear', { nombre: `Copia ${ide.proyecto!.nombre} ${fechaDeHoy()} ${new Date().toTimeString().slice(0, 5).replace(':', '-')}` })
    if (ruta) notar(`Copia guardada en ${ruta}`)
  })
  const restaurar = () => una('restaurar', async () => {
    const ruta = await invoke<string | null>('respaldo_elegir')
    if (!ruta) return
    if (!(await preguntar('Restaurar la copia', `Los datos actuales se sustituirán por los de «${ruta.split(/[\\/]/).at(-1)}». No se puede deshacer.`, 'Restaurar', true))) return
    const r = await invoke<{ registros: number }>('respaldo_restaurar', { ruta })
    await ide.leerTablas()
    await ide.republicar()
    notar(`Copia restaurada: ${registros(r.registros)}`)
  })
  const comprobar = () => una('comprobar', async () => {
    const l = await invoke<string[]>('base_comprobar')
    if (l.length) await avisar('La base tiene problemas', `${l.slice(0, 10).map((t) => `• ${t}`).join('\n')}${l.length > 10 ? `\ny ${l.length - 10} más.` : ''}`, 'error')
    else notar('La base de datos está bien')
  })
  const compactar = () => una('compactar', async () => {
    if (!(await preguntar('Compactar la base', c.motor === 'sqlite' ? 'Recupera el espacio de lo que se ha borrado. Cierra antes la aplicación si está en marcha.' : 'Recupera el espacio de lo que se ha borrado. Mientras dura, nadie más puede usar las tablas: hazlo cuando no haya gente trabajando.', 'Compactar'))) return
    const antes = info?.bytes ?? 0
    await invoke('base_compactar')
    await leer()
    notar(`Base compactada: de ${tamano(antes)} a ${tamano(info!.bytes)}`)
  })
  const campos = (n: number) => `${n} ${n === 1 ? 'campo' : 'campos'}`
</script>

<div class="editor">
  <h2><Icono nombre="base" medida={20} />Base de datos</h2>
  <dl>
    <div><dt>Motor</dt><dd>{MOTORES[c.motor].nombre} {info?.version ?? ''}</dd></div>
    <div><dt>{c.motor === 'sqlite' ? 'Archivo' : 'Servidor'}</dt><dd>{c.motor === 'sqlite' ? c.archivo : `${c.servidor}, base ${c.base}`}</dd></div>
    <div><dt>Tamaño</dt><dd>{info ? tamano(info.bytes) : '…'}</dd></div>
  </dl>

  <h3>Tablas</h3>
  {#if ide.propias.length}
    <table>
      <thead><tr><th>Tabla</th><th class="num">Registros</th><th>Campos</th><th>Índices</th><th>Depende de</th></tr></thead>
      <tbody>
        {#each ide.propias as t (t.nombre)}
          <tr>
            <td><button class="enlace" onclick={() => ide.mostrar({ que: 'tabla', nombre: t.nombre })}>{t.nombre}</button></td>
            <td class="num">{cantidad(ide.recuentos[t.nombre])}</td>
            <td>{campos(t.columnas.length)}</td>
            <td>{t.indices?.length || ''}</td>
            <td>{[...new Set(t.columnas.map((k) => k.referencia).filter(Boolean))].join(', ')}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}<p>Todavía no hay tablas.</p>{/if}
  <div class="botones">
    <button class="btn" onclick={() => ide.mostrar({ que: 'diagrama' })}><Icono nombre="diagrama" />Ver el diagrama</button>
    <button class="btn" onclick={() => (ide.importando = {})}><Icono nombre="importar" />Importar datos…</button>
    <button class="btn" disabled={!ide.propias.length} onclick={() => (ide.exportando = {})}><Icono nombre="descargar" />Exportar a SQL…</button>
  </div>

  <h3>Mantenimiento</h3>
  <ul>
    <li><div><b>Copia de seguridad</b><span>Un archivo con todas las tablas y sus registros. Sirve también para llevarlos a otro motor.</span></div><button class="btn" disabled={!!ocupado} onclick={copiar}>{ocupado === 'copia' ? 'Copiando…' : 'Hacer una copia…'}</button></li>
    <li><div><b>Restaurar</b><span>Sustituye los datos actuales por los de una copia.</span></div><button class="btn" disabled={!!ocupado} onclick={restaurar}>{ocupado === 'restaurar' ? 'Restaurando…' : 'Restaurar una copia…'}</button></li>
    <li><div><b>Comprobar</b><span>Busca daños en los archivos y registros que apunten a otros que no existen.</span></div><button class="btn" disabled={!!ocupado} onclick={comprobar}>{ocupado === 'comprobar' ? 'Comprobando…' : 'Comprobar la base'}</button></li>
    <li><div><b>Compactar</b><span>Recupera el espacio de lo que se ha borrado.</span></div><button class="btn" disabled={!!ocupado} onclick={compactar}>{ocupado === 'compactar' ? 'Compactando…' : 'Compactar la base'}</button></li>
  </ul>
</div>

<style>
  .editor { height: 100%; padding: 20px 24px; overflow: auto; }
  .editor > * { max-width: 860px; }
  h2 { display: flex; align-items: center; gap: 8px; font-size: 20px; }
  h3 { margin: 26px 0 8px; font-size: 15px; }
  dl { display: flex; flex-wrap: wrap; gap: 6px 36px; margin: 14px 0 0; }
  dt { color: var(--tenue); font-size: 13px; }
  dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 6px 8px; border-bottom: 1px solid var(--linea); color: var(--tenue); font-weight: 500; text-align: left; }
  td { padding: 5px 8px; border-bottom: 1px solid var(--linea); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .enlace { padding: 0; border: 0; background: none; color: var(--acento); font-weight: 500; cursor: pointer; }
  .enlace:hover { text-decoration: underline; }
  .botones { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 10px 0; border-bottom: 1px solid var(--linea); }
  li div { display: grid; }
  li b { font-weight: 500; }
  li span { color: var(--tenue); font-size: 13px; }
  p { color: var(--tenue); }
</style>
