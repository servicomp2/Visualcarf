<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { aArchivo, type Columna, type Tabla, type Tipo, type Valor } from '../nucleo/modelo'
  import { ide } from './estado.svelte'
  import { columnaVacia, registros, TIPOS } from './tablas'

  let { tabla, alCerrar }: { tabla?: string; alCerrar: () => void } = $props()
  interface Muestra {
    encabezados: string[]
    filas: Valor[][]
    total: number
    tipos: Tipo[]
    hojas: string[]
    hoja: string | null
    separador: string | null
    codificacion: string | null
    encabezado: boolean
  }
  interface Fallo { fila: number; campo: string | null; motivo: string }

  let ruta = $state('')
  let m = $state.raw<Muestra | null>(null)
  let error = $state('')
  let fallos = $state.raw<Fallo[]>([])
  let ocupado = $state(false)
  /** Cadena vacía: una tabla nueva. */
  // svelte-ignore state_referenced_locally
  let destino = $state(tabla ?? '')
  let nombreNueva = $state('')
  /** A qué campo va cada columna del archivo; vacío, no se importa. */
  let campos = $state<string[]>([])
  let tipos = $state<Tipo[]>([])
  let coma = $state<'' | 'si' | 'no'>('')
  let fecha = $state<'' | 'dia' | 'mes'>('')
  let repetidos = $state<'fallar' | 'saltar' | 'actualizar'>('fallar')

  const t = $derived(ide.propias.find((t) => t.nombre === destino))
  const clave = $derived(t?.columnas.find((c) => c.clave))
  const aNombre = (s: string) => aArchivo(s).replaceAll('-', '_').replace(/^(\d)/, 'c_$1') || 'campo'
  const llano = (s: string) => aNombre(s).replaceAll('_', '')
  const elegidas = $derived(campos.map((c, i) => [i, c.trim()] as [number, string]).filter(([, c]) => c))
  const dos = $derived(elegidas.find(([, c], i) => elegidas.some(([, o], k) => k < i && o.toLowerCase() === c.toLowerCase()))?.[1])
  const faltan = $derived(t ? t.columnas.filter((c) => c.obligatoria && !c.automatica && !c.predeterminado && !elegidas.some(([, n]) => n === c.nombre)).map((c) => c.nombre) : [])
  const conClave = $derived(!!clave && elegidas.some(([, n]) => n === clave!.nombre))

  function repartir() {
    if (!m) return
    fallos = []
    if (!destino) {
      const usados: string[] = []
      campos = m.encabezados.map((e) => {
        let n = aNombre(e)
        for (let i = 2; usados.includes(n); i++) n = `${aNombre(e)}_${i}`
        usados.push(n)
        return n
      })
      tipos = [...m.tipos]
    } else {
      const libres = [...(t?.columnas ?? [])]
      campos = m.encabezados.map((e) => {
        const i = libres.findIndex((c) => llano(c.nombre) === llano(e))
        return i < 0 ? '' : libres.splice(i, 1)[0].nombre
      })
      // Sin títulos que coincidan, en el orden de la tabla.
      if (!m.encabezado && campos.every((c) => !c)) {
        const orden = (t?.columnas ?? []).filter((c) => m!.encabezados.length >= (t?.columnas.length ?? 0) || !c.automatica)
        campos = m.encabezados.map((_, i) => orden[i]?.nombre ?? '')
      }
    }
  }
  async function leer(opciones: Record<string, unknown> = {}) {
    error = ''
    ocupado = true
    try {
      m = await invoke<Muestra>('importar_leer', { ruta, opciones })
      repartir()
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
  const releer = (v: Record<string, unknown>) => leer({ hoja: m!.hoja, separador: m!.separador, codificacion: m!.codificacion, encabezado: m!.encabezado, ...v })

  async function elegir() {
    error = ''
    try {
      const r = await invoke<string | null>('importar_elegir')
      if (!r) return
      ruta = r
      if (/\.sql$/i.test(r)) return await conSql(r)
      nombreNueva = aNombre(r.split(/[\\/]/).at(-1)!.replace(/\.[^.]+$/, ''))
      await leer()
    } catch (e) {
      error = mensajeError(e)
    }
  }
  async function conSql(r: string) {
    const [cuantas, peligro] = await invoke<[number, number]>('importar_sql_mirar', { ruta: r })
    if (!cuantas) return void (error = 'El archivo no tiene ninguna orden.')
    const aviso = peligro ? ` ${peligro} ${peligro === 1 ? 'borra' : 'borran'} tablas o registros enteros.` : ''
    if (!(await preguntar('Importar órdenes SQL', `El archivo tiene ${cuantas} ${cuantas === 1 ? 'orden' : 'órdenes'}, que cambiarán esta base de datos.${aviso} Si alguna falla, no se guarda ninguna.`, 'Importar', peligro > 0))) return
    ocupado = true
    try {
      await invoke('importar_sql', { ruta: r })
      await ide.leerTablas()
      notar('Órdenes importadas')
      alCerrar()
    } finally {
      ocupado = false
    }
  }
  async function importar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    fallos = []
    ocupado = true
    const nombre = destino || nombreNueva.trim()
    let nueva: Tabla | null = null
    if (!destino) {
      const columnas = elegidas.map(([i, n]): Columna => ({ ...columnaVacia(), nombre: n, tipo: tipos[i] }))
      // Una columna «id» con números ya identifica los registros; si no, se numeran solos.
      const propia = columnas.find((c) => c.nombre.toLowerCase() === 'id' && c.tipo === 'entero')
      if (propia) Object.assign(propia, { clave: true, automatica: true })
      else columnas.unshift({ ...columnaVacia(), nombre: columnas.some((c) => c.nombre.toLowerCase() === 'id') ? 'id_registro' : 'id', tipo: 'entero', clave: true, automatica: true })
      nueva = { nombre, columnas }
    }
    try {
      const r = await invoke<{ fallos: Fallo[]; leidos: number; anadidos: number }>('importar_hacer', {
        encargo: {
          tabla: nombre, nueva, columnas: elegidas, repetidos: conClave ? repetidos : 'fallar',
          formato: { coma: coma ? coma === 'si' : null, mes_primero: fecha ? fecha === 'mes' : null },
        },
      })
      if (r.fallos.length) return void (fallos = r.fallos)
      await ide.leerTablas()
      ide.mostrar({ que: 'tabla', nombre })
      notar(r.anadidos === r.leidos ? `${registros(r.anadidos)} importados` : `${registros(r.leidos)} leídos, ${r.anadidos} nuevos`)
      alCerrar()
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
  $effect(() => () => void invoke('importar_soltar'))
</script>

<Dialogo titulo="Importar datos" ancho="820px" {alCerrar}>
  <form onsubmit={importar}>
    <div class="archivo">
      <button type="button" class={['btn', { principal: !m }]} disabled={ocupado} onclick={elegir}>Elegir archivo…</button>
      <span>{ruta ? ruta.split(/[\\/]/).at(-1) : 'Excel, LibreOffice, CSV, texto o SQL'}</span>
    </div>
    {#if m}
      <div class="opciones">
        <label class="marca"><input type="checkbox" checked={m.encabezado} onchange={(e) => releer({ encabezado: e.currentTarget.checked })} />La primera fila son títulos</label>
        {#if m.hojas.length > 1}<label>Hoja<select class="campo" value={m.hoja} onchange={(e) => releer({ hoja: e.currentTarget.value, encabezado: null })}>{#each m.hojas as h (h)}<option>{h}</option>{/each}</select></label>{/if}
        {#if m.separador}
          <label>Separador<select class="campo" id="importar-separador" value={m.separador} onchange={(e) => releer({ separador: e.currentTarget.value })}><option value=";">Punto y coma</option><option value=",">Coma</option><option value={'\t'}>Tabulador</option><option value="|">Barra vertical</option></select></label>
          <label>Letras<select class="campo" value={m.codificacion} onchange={(e) => releer({ codificacion: e.currentTarget.value })}><option value="UTF-8">Unicode (UTF-8)</option><option value="windows-1252">Windows</option>{#if !['UTF-8', 'windows-1252'].includes(m.codificacion ?? '')}<option>{m.codificacion}</option>{/if}</select></label>
          <label>Decimales<select class="campo" bind:value={coma}><option value="">Según los datos</option><option value="si">Con coma: 1.234,5</option><option value="no">Con punto: 1,234.5</option></select></label>
          <label>Fechas<select class="campo" bind:value={fecha}><option value="">Según los datos</option><option value="dia">Día/mes/año</option><option value="mes">Mes/día/año</option></select></label>
        {/if}
      </div>
      <div class="opciones">
        <label>Se guardan en<select class="campo" id="importar-destino" bind:value={destino} onchange={repartir}><option value="">Una tabla nueva</option>{#each ide.propias as o (o.nombre)}<option>{o.nombre}</option>{/each}</select></label>
        {#if !destino}<label>Nombre de la tabla<input class="campo" id="importar-nombre" bind:value={nombreNueva} required /></label>{/if}
        {#if conClave}<label>Si ya existe un registro con la misma clave<select class="campo" id="importar-repetidos" bind:value={repetidos}><option value="fallar">No importar nada</option><option value="saltar">Dejarlo como está</option><option value="actualizar">Actualizarlo</option></select></label>{/if}
      </div>
      <div class="marco">
        <table>
          <thead><tr><th>Columna del archivo</th><th>Ejemplos</th><th>Va al campo</th>{#if !destino}<th>Tipo</th>{/if}</tr></thead>
          <tbody>
            {#each m.encabezados as h, i (i)}
              <tr class={{ fuera: !campos[i] }}>
                <td>{h}</td>
                <td class="muestra">{m.filas.map((f) => f[i]).filter((v) => v !== null && v !== '').slice(0, 3).join(' · ')}</td>
                <td>
                  {#if destino}
                    <select class="campo" aria-label="Campo de {h}" bind:value={campos[i]}><option value="">No se importa</option>{#each t?.columnas ?? [] as c (c.nombre)}<option>{c.nombre}</option>{/each}</select>
                  {:else}<input class="campo" aria-label="Campo de {h}" placeholder="No se importa" bind:value={campos[i]} />{/if}
                </td>
                {#if !destino}<td><select class="campo" aria-label="Tipo de {h}" disabled={!campos[i]} bind:value={tipos[i]}>{#each TIPOS as [v, x] (v)}<option value={v}>{x}</option>{/each}</select></td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if dos}<p class="error">Hay dos columnas que van al campo «{dos}».</p>
      {:else if faltan.length}<p class="aviso">Sin datos para {faltan.join(', ')}, que {faltan.length === 1 ? 'es obligatorio' : 'son obligatorios'}.</p>{/if}
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if fallos.length}
      <div class="fallos" role="alert">
        <b>No se ha importado nada. Corrige esto en el archivo, o cambia el tipo del campo:</b>
        <ul>{#each fallos.slice(0, 50) as f, i (i)}<li>Registro {f.fila}{f.campo ? `, ${f.campo}` : ''}: {f.motivo}</li>{/each}</ul>
        {#if fallos.length > 50}<p>Y {fallos.length - 50} más.</p>{/if}
      </div>
    {/if}
    <div class="botones">
      <button type="button" class="btn" onclick={alCerrar}>Cancelar</button>
      <button class="btn principal" disabled={!m || ocupado || !elegidas.length || !!dos || !m.total}>{ocupado ? 'Un momento…' : m ? `Importar ${registros(m.total)}` : 'Importar'}</button>
    </div>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 14px; padding: 20px; }
  .archivo { display: flex; align-items: center; gap: 12px; color: var(--tenue); }
  .opciones { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; }
  .opciones label:not(.marca) { display: grid; flex: 1 1 150px; gap: 4px; font-size: 13px; font-weight: 500; }
  .opciones .campo { font-weight: 400; }
  .marca { display: flex; flex: 1 1 100%; align-items: center; gap: 8px; }
  .marco { max-height: 300px; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); }
  table { width: 100%; border-collapse: collapse; }
  th { position: sticky; top: 0; z-index: 1; padding: 6px 10px; border-bottom: 1px solid var(--linea); background: var(--fondo); font-weight: 500; text-align: left; }
  td { padding: 4px 10px; border-bottom: 1px solid var(--linea); }
  td .campo { min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
  .muestra { max-width: 240px; overflow: hidden; color: var(--tenue); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
  .fuera td:first-child, .fuera .muestra { opacity: 0.5; }
  .aviso { color: var(--aviso); }
  .fallos { max-height: 170px; padding: 12px; overflow: auto; border: 1px solid var(--error); border-radius: var(--radio); font-size: 13px; }
  .fallos b { font-weight: 500; }
  ul { margin: 6px 0 0; padding-left: 18px; }
  .botones { display: flex; justify-content: end; gap: 8px; }
</style>
