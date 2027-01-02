<script lang="ts">
  import { relacionDe } from '../nucleo/generador'
  import { heredaDe } from '../nucleo/herencia'
  import Icono from '../nucleo/Icono.svelte'
  import { aTitulo, CATALOGO, type Control, type Formulario } from '../nucleo/modelo'
  import { renombrarEnTextos, type Evento } from '../nucleo/acciones'
  import Acciones from './Acciones.svelte'
  import { ide } from './estado.svelte'
  import { eventosControl, eventosFormulario, filasControl, filasFormulario, type Fila } from './filas'
  import { elegirIcono, elegirImagen } from './imagen'
  import CampoValor from './CampoValor.svelte'
  import EditorColumnas from './EditorColumnas.svelte'
  import DatosInforme from './DatosInforme.svelte'
  import EditorCondiciones from './EditorCondiciones.svelte'
  import { citas, comparables, filasElemento, filasInforme, filasSeccion, nombreElemento } from './informes'
  import { nombreSeccion, type Elemento, type Informe, type Seccion } from '../nucleo/reporte'
  import { malNombre } from '../nucleo/codigo/proyecto'
  import { codigo } from './codigo.svelte'
  import { renombrarControlEnCodigo, renombrarMiembroEnCodigo, renombrarUnidadEnCodigo } from './renombrar'
  import { pref } from './preferencias.svelte'
  import Reglas from './Reglas.svelte'
  import SelectorIcono from './SelectorIcono.svelte'

  const p = $derived(ide.proyecto!)
  const f = $derived(ide.formulario!)
  const inf = $derived(ide.informe)
  const seccion = $derived(ide.seccion === null ? undefined : inf?.secciones[ide.seccion])
  const varios = $derived(ide.elegidos.length > 1 || ide.elementos.length > 1)
  /** Lo que se está cambiando: los controles elegidos o el propio formulario. */
  const objetos = $derived<(Control | Formulario | Informe | Seccion | Elemento)[]>(inf ? (ide.elementos.length ? ide.elementos : [seccion ?? inf]) : ide.elegidos.length ? ide.elegidos : [f])
  const primero = $derived(objetos[0] as any)
  /** Identifica lo que se edita: las secciones no tienen identificador propio. */
  const clave = $derived<string>(primero.id ?? `${inf?.id}-${ide.seccion}`)

  const filas = $derived.by<Fila<any>[]>(() => {
    if (inf) {
      if (!ide.elementos.length) return seccion ? filasSeccion(seccion) : filasInforme(inf, ide.tablas)
      const [base, ...otras] = ide.elementos.map((e) => filasElemento(inf, e, ide.tablas))
      return otras.length ? base.filter((x) => !['campo', 'relacion', 'x', 'y'].includes(x.id) && x.cat !== 'Condiciones' && otras.every((l) => l.some((y) => y.id === x.id))) : base
    }
    const eventos = ide.pestanaPropiedades === 'eventos'
    if (!ide.elegidos.length) return eventos ? eventosFormulario() : filasFormulario(p, f, ide.tablas)
    const de = (c: Control) => (eventos ? eventosControl(c) : filasControl(p, f, c, ide.tablas))
    const [base, ...otras] = ide.elegidos.map(de)
    if (!otras.length) return base
    // Con varios elegidos, solo lo que todos comparten y tiene sentido igualar.
    return base.filter((x) => !['nombre', 'orden', 'columnas', 'elementos', 'reglas', 'filtro', 'enlace', 'calculo'].includes(x.id) && otras.every((l) => l.some((y) => y.id === x.id)))
  })
  const grupos = $derived.by(() => {
    if (pref.orden === 'alfabetico') return [['', [...filas].sort((a, b) => a.nombre.localeCompare(b.nombre))]] as [string, Fila<any>[]][]
    const orden = ['Contenido', 'Ventana', 'Datos', 'Página', 'Formato', 'Validación', 'Apariencia', 'Condiciones', 'Páginas', 'Comportamiento', 'Diseño', 'Eventos']
    return orden.map((c) => [c, filas.filter((x) => x.cat === c)] as [string, Fila<any>[]]).filter(([, l]) => l.length)
  })
  let cerrados = $state<string[]>([])
  let actual = $state('')
  const descrita = $derived(filas.find((x) => x.id === actual))

  function poner(x: Fila<any>, v: unknown) {
    ide.cambiar(() => objetos.forEach((o) => x.poner(o, v)), `${clave}.${x.id}`)
  }
  const mezcla = (x: Fila<any>) => varios && objetos.some((o) => JSON.stringify(x.leer(o)) !== JSON.stringify(x.leer(primero)))

  let columnas = $state(false)
  let errorNombre = $state('')
  function renombrar(e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    const otros: { nombre: string }[] = inf ? (p.informes ?? []) : ide.elegidos.length ? ide.contexto.controles.filter((o) => o.id !== primero.id) : p.formularios
    errorNombre = !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n)
      ? 'Usa letras y números, sin espacios.'
      : otros.some((o) => o !== primero && o.nombre.toLowerCase() === n.toLowerCase()) ? 'Ese nombre ya está en uso.'
      : !ide.conCodigo ? '' : !inf && !ide.elegidos.length ? ide.malNombreDeUnidad(n, f.id) : malNombre(n) ? `Ese nombre no vale en el código: ${malNombre(n)}.` : ''
    if (!errorNombre)
      ide.cambiar(() => {
        // Las acciones citan los controles por su nombre: {txtNombre}.
        if (ide.elegidos.length) for (const o of [f, ...p.formularios.filter((o) => heredaDe(p, o, f.id))]) renombrarEnTextos(o, primero.nombre, n)
        const antes = primero.nombre
        if (inf) renombrarMiembroEnCodigo(p, 'Reports', antes, n)
        else if (ide.elegidos.length) renombrarControlEnCodigo(p, f, antes, n)
        else {
          renombrarUnidadEnCodigo(p, antes, n)
          codigo.renombrar(antes, n)
        }
        if (!inf && !ide.elegidos.length) f.nombre = n
        else primero.nombre = n
      })
  }
  $effect(() => {
    void clave
    errorNombre = ''
  })

  function numero(x: Fila<any>, e: Event & { currentTarget: HTMLInputElement }) {
    const s = e.currentTarget.value.trim()
    const n = Number(s)
    if (!s) poner(x, undefined)
    else if (Number.isFinite(n)) poner(x, Math.min(x.max ?? Infinity, Math.max(x.min ?? -Infinity, n)))
    e.currentTarget.value = String(x.leer(primero) ?? '')
  }
  function alternarColumna(campo: string, si: boolean) {
    const t = ide.tablas.find((t) => t.nombre === primero.tabla)!
    ide.cambiar(() => {
      if (!si) return void (primero.columnas = primero.columnas.filter((k: { campo: string }) => k.campo !== campo))
      const relacion = relacionDe(t.columnas.find((k) => k.nombre === campo)!, ide.tablas)
      primero.columnas.push({ campo, titulo: aTitulo(campo), ...(relacion && { relacion }) })
    })
  }
  const LADOS = [['arriba', 'Arriba'], ['izquierda', 'Izquierda'], ['derecha', 'Derecha'], ['abajo', 'Abajo']] as const
  const rotulo = (o: Control) => `${o.nombre}: ${CATALOGO[o.tipo].nombre}`
</script>

<div class="propiedades">
  {#if inf}
    <select class="campo objeto" aria-label="Objeto" value={ide.elementos.length > 1 ? '*' : (ide.elementos[0]?.id ?? (ide.seccion === null ? '' : `s${ide.seccion}`))}
      onchange={(e) => { const v = e.currentTarget.value; if (/^s\d+$/.test(v)) ide.elegirSeccion(Number(v.slice(1))); else ide.elegirElementos(v ? [v] : []) }}>
      <option value="">{inf.nombre}: Informe</option>
      {#if ide.elementos.length > 1}<option value="*">{ide.elementos.length} elementos</option>{/if}
      {#each inf.secciones as s, i (i)}<optgroup label={nombreSeccion(inf, s)}><option value="s{i}">{nombreSeccion(inf, s)}</option>{#each s.elementos as e (e.id)}<option value={e.id}>{nombreElemento(e)}</option>{/each}</optgroup>{/each}
    </select>
  {:else}
  <select class="campo objeto" aria-label="Objeto" value={ide.elegidos.length === 1 ? ide.elegidos[0].id : varios ? '*' : ''} onchange={(e) => (ide.seleccion = e.currentTarget.value ? [e.currentTarget.value] : [])}>
    <option value="">{f.nombre}: Formulario</option>
    {#if varios}<option value="*">{ide.elegidos.length} controles</option>{/if}
    {#each f.controles as o (o.id)}<option value={o.id}>{rotulo(o)}</option>{/each}
  </select>
  {/if}
  <div class="barra" role="toolbar">
    <button title="Por categorías" aria-pressed={pref.orden === 'categorias'} onclick={() => (pref.orden = 'categorias')}><Icono nombre="categorias" /></button>
    <button title="Alfabético" aria-pressed={pref.orden === 'alfabetico'} onclick={() => (pref.orden = 'alfabetico')}><Icono nombre="alfabetico" /></button>
    {#if !inf}
    <i></i>
    <button title="Propiedades" aria-pressed={ide.pestanaPropiedades === 'propiedades'} onclick={() => (ide.pestanaPropiedades = 'propiedades')}><Icono nombre="propiedades" /></button>
    <button title="Eventos" data-eventos aria-pressed={ide.pestanaPropiedades === 'eventos'} onclick={() => (ide.pestanaPropiedades = 'eventos')}><Icono nombre="eventos" /></button>
    {/if}
  </div>

  <div class="filas">
    {#each grupos as [cat, lista] (cat)}
      {#if cat}
        <button class="categoria" aria-expanded={!cerrados.includes(cat)} onclick={() => (cerrados = cerrados.includes(cat) ? cerrados.filter((c) => c !== cat) : [...cerrados, cat])}>
          <span>{cerrados.includes(cat) ? '▸' : '▾'}</span>{cat}
        </button>
      {/if}
      {#if !cerrados.includes(cat)}
        {#each lista as x (x.id)}
          {const v = $derived(x.leer(primero))}
          {const id = $derived(`prop-${x.id.replace('.', '-')}`)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class={['fila', x.tipo, { actual: actual === x.id }]} onfocusin={() => (actual = x.id)} onpointerdown={() => (actual = x.id)}>
            <label for={id} title={x.nombre}>{x.nombre}</label>
            {#if x.tipo === 'nombre'}
              <input class="campo" {id} value={v} aria-invalid={!!errorNombre} onchange={renombrar} />
              {#if errorNombre}<p class="error">{errorNombre}</p>{/if}
            {:else if x.tipo === 'texto'}
              <input class="campo" {id} value={mezcla(x) ? '' : (v ?? '')} oninput={(e) => poner(x, e.currentTarget.value)} />
            {:else if x.tipo === 'parrafo'}
              <textarea class="campo" {id} rows="2" value={v ?? ''} oninput={(e) => poner(x, e.currentTarget.value)}></textarea>
            {:else if x.tipo === 'lineas'}
              <textarea class="campo" {id} rows="4" value={(v ?? []).join('\n')} onchange={(e) => poner(x, [...new Set(e.currentTarget.value.split('\n').map((s) => (primero.tipo === 'arbol' ? s.trimEnd() : s.trim())).filter((s) => s.trim()))])}></textarea>
            {:else if x.tipo === 'numero'}
              <input class="campo" {id} inputmode="decimal" value={mezcla(x) ? '' : (v ?? '')} placeholder={x.vacio} onchange={(e) => numero(x, e)}
                onkeydown={(e) => { if (e.key === 'Enter') numero(x, e) }} />
            {:else if x.tipo === 'si'}
              <span class="marca"><input type="checkbox" {id} checked={!!v} indeterminate={mezcla(x)} onchange={(e) => poner(x, e.currentTarget.checked)} /></span>
            {:else if x.tipo === 'lista'}
              <select class="campo" {id} value={v ?? ''} onchange={(e) => poner(x, e.currentTarget.value)}>
                {#each x.opciones ?? [] as [k, t] (k)}<option value={k}>{t}</option>{/each}
                {#if v && !x.opciones?.some(([k]) => k === v)}<option value={v}>{v} (no disponible)</option>{/if}
              </select>
            {:else if x.tipo === 'color'}
              <span class="color">
                <input type="color" aria-label="Elegir {x.nombre.toLowerCase()}" class={{ sin: !v }} value={v ?? '#ffffff'} oninput={(e) => poner(x, e.currentTarget.value)} />
                <input class="campo" {id} value={v ?? ''} placeholder={x.vacio ?? 'Del tema'} spellcheck="false" onchange={(e) => {
                  const s = e.currentTarget.value.trim()
                  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s)
                  if (!s) poner(x, '')
                  else if (m) poner(x, `#${(m[1].length === 3 ? [...m[1]].map((h) => h + h).join('') : m[1]).toLowerCase()}`)
                  e.currentTarget.value = x.leer(primero) ?? ''
                }} />
                {#if v}<button title={inf ? 'Quitar el color' : 'Volver al del tema'} aria-label="Quitar {x.nombre.toLowerCase()}" onclick={() => poner(x, '')}><Icono nombre="cerrar" medida={12} /></button>{/if}
              </span>
            {:else if x.tipo === 'imagen' || x.tipo === 'icono'}
              <span class="imagen">
                {#if v}<img src={v} alt="" />{/if}
                <button class="btn" {id} onclick={async () => { const i = await (x.tipo === 'icono' ? elegirIcono() : elegirImagen()); if (i) poner(x, i) }}>Elegir…</button>
                {#if v}<button title="Quitar" aria-label="Quitar {x.nombre.toLowerCase()}" onclick={() => poner(x, undefined)}><Icono nombre="cerrar" medida={12} /></button>{/if}
              </span>
            {:else if x.tipo === 'glifo'}
              <SelectorIcono valor={v} alCambiar={(n) => poner(x, n)} />
            {:else if x.tipo === 'menu'}
              <button class="btn" {id} onclick={() => (ide.editandoMenu = primero.id)}><Icono nombre="editar" />Editar…</button>
            {:else if x.tipo === 'anclas'}
              <div class="anclas">
                {#each LADOS as [k, t] (k)}
                  <button class="lado {k}" title="Sujetar a: {t.toLowerCase()}" aria-label={t} aria-pressed={v[k]} onclick={() => poner(x, { ...$state.snapshot(v), [k]: !v[k] })}></button>
                {/each}
                <i class="centro"></i>
                {#if v.izquierda && v.derecha}<i class="estira h">↔</i>{/if}
                {#if v.arriba && v.abajo}<i class="estira v">↕</i>{/if}
              </div>
            {:else if x.tipo === 'columnas'}
              <div class="columnas">
                {#each ide.tablas.find((t) => t.nombre === primero.tabla)?.columnas ?? [] as k (k.nombre)}
                  {const puesta = $derived(primero.columnas?.find((q: { campo: string }) => q.campo === k.nombre))}
                  <div>
                    <input type="checkbox" checked={!!puesta} aria-label="Mostrar {k.nombre}" onchange={(e) => alternarColumna(k.nombre, e.currentTarget.checked)} />
                    {#if puesta}<input class="campo" value={puesta.titulo} aria-label="Título de {k.nombre}" oninput={(e) => ide.cambiar(() => (puesta.titulo = e.currentTarget.value), `${primero.id}.${k.nombre}`)} />
                    {:else}<span>{k.nombre}</span>{/if}
                  </div>
                {/each}
                <button class="btn" onclick={() => (columnas = true)}><Icono nombre="editar" />Orden, medida y fórmulas…</button>
              </div>
            {:else if x.tipo === 'acciones'}
              <Acciones acciones={v} titulo="{(primero as Control).nombre}: {x.nombre.toLowerCase()}" lugar={{ formulario: f.id, control: ide.elegidos.length ? primero.id : undefined, evento: x.id as Evento }} alCambiar={(a) => poner(x, a)} />
            {:else if x.tipo === 'formula'}
              <div class="amplio"><CampoValor valor={v ?? ''} etiqueta={x.nombre} alCambiar={(t) => poner(x, t)} /></div>
            {:else if x.tipo === 'condiciones_tabla'}
              <div class="amplio"><EditorCondiciones condiciones={v} tabla={primero.tabla ?? ''} alCambiar={(c) => poner(x, c)} /></div>
            {:else if x.tipo === 'reglas'}
              <Reglas control={primero} reglas={v} alCambiar={(l) => poner(x, l)} />
            {:else if x.tipo === 'citado'}
              <div class="amplio"><CampoValor valor={v ?? ''} parrafo={x.parrafo} etiqueta={x.nombre} citas={citas(inf!, ide.tablas)} alCambiar={(t) => poner(x, t)} /></div>
            {:else if x.tipo === 'condiciones'}
              <div class="amplio"><EditorCondiciones condiciones={v ?? { unir: 'todas', lista: [] }} campos={comparables(inf!, ide.tablas)} citas={citas(inf!, ide.tablas)} anadir="Añadir condición" alCambiar={(c) => poner(x, c)} /></div>
            {:else if x.tipo === 'filtro'}
              <div class="amplio"><EditorCondiciones condiciones={v} tabla={inf!.tabla ?? ''} citas={citas(inf!, ide.tablas, true)} alCambiar={(c) => poner(x, c)} /></div>
            {:else if x.tipo === 'resaltes'}
              <DatosInforme que="resaltes" resaltes={v} alCambiar={(l) => poner(x, l)} />
            {:else if x.tipo === 'grupos' || x.tipo === 'orden' || x.tipo === 'parametros'}
              <DatosInforme que={x.tipo} />
            {/if}
          </div>
        {/each}
      {/if}
    {:else}
      <p class="nada">{inf ? 'Los elementos elegidos no comparten propiedades.' : 'Este control no tiene eventos.'}</p>
    {/each}
  </div>
  {#if columnas && primero.columnas}<EditorColumnas control={primero as Control} alCerrar={() => (columnas = false)} />{/if}
  {#if pref.descripcion}<div class="descripcion">{#if descrita}<b>{descrita.nombre}</b><p>{descrita.ayuda}</p>{/if}</div>{/if}
</div>

<style>
  .propiedades { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; }
  .objeto { flex: none; width: calc(100% - 12px); margin: 6px 6px 0; font-weight: 500; }
  .barra { display: flex; flex: none; align-items: center; gap: 1px; padding: 4px 6px; border-bottom: 1px solid var(--linea); }
  .barra button { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 1px solid transparent; border-radius: 3px; background: none; cursor: pointer; }
  .barra button:hover { background: var(--resalte); }
  .barra button[aria-pressed='true'] { border-color: var(--acento); background: var(--resalte); }
  .barra i { width: 1px; height: 18px; margin: 0 4px; background: var(--linea); }
  .filas { flex: 1; min-height: 0; overflow: auto; }
  .categoria { display: flex; gap: 4px; width: 100%; padding: 4px 6px; border: 0; border-bottom: 1px solid var(--linea); background: var(--fondo); font-weight: 700; text-align: left; cursor: pointer; }
  .categoria span { width: 12px; color: var(--tenue); }
  .fila { display: grid; grid-template-columns: minmax(0, 43%) minmax(0, 1fr); align-items: center; min-height: 28px; border-bottom: 1px solid var(--linea); }
  .fila > label { align-self: stretch; padding: 5px 6px 4px 22px; overflow: hidden; border-right: 1px solid var(--linea); text-overflow: ellipsis; white-space: nowrap; }
  .fila.actual > label { background: var(--resalte); }
  .fila :global(.campo), .objeto { min-height: 27px; padding: 2px 6px; font-size: 13px; }
  .fila > :global(.campo), .color .campo, .fila > :global(.selector .campo) { border-color: transparent; border-radius: 0; background-color: transparent; }
  .fila :global(select.campo) { padding-right: 24px; }
  .fila > textarea { resize: vertical; }
  .fila .btn { min-height: 24px; margin: 1px 4px; padding: 0 8px; font-size: 12px; justify-self: start; }
  .marca { padding: 0 7px; line-height: 0; }
  .color, .imagen { display: flex; align-items: center; min-width: 0; }
  .color input[type='color'] { flex: none; width: 22px; height: 20px; margin-left: 5px; padding: 1px; border: 1px solid var(--borde); border-radius: 2px; background: none; }
  .color input.sin { opacity: 0.4; }
  .color button, .imagen button:not(.btn) { flex: none; display: grid; place-items: center; width: 22px; height: 24px; padding: 0; border: 0; background: none; cursor: pointer; }
  .imagen img { width: 22px; height: 22px; margin-left: 5px; object-fit: contain; }
  .fila:is(.columnas, .acciones, .reglas, .anclas, .citado, .formula, .condiciones_tabla, .condiciones, .filtro, .resaltes, .grupos, .orden, .parametros) { grid-template-columns: 1fr; }
  .fila:is(.columnas, .acciones, .reglas, .anclas, .citado, .formula, .condiciones_tabla, .condiciones, .filtro, .resaltes, .grupos, .orden, .parametros) > label { border-right: 0; }
  .amplio { min-width: 0; padding: 2px 8px 8px; }
  .fila.acciones > label { font-weight: 500; }
  .fila.reglas > :global(.reglas) { padding: 4px 8px 8px; }
  .columnas > div.columnas { display: block; padding: 0; }
  .columnas > div:not(.columnas) { display: flex; align-items: center; gap: 7px; min-height: 28px; padding: 0 8px 0 22px; }
  div.anclas:not(.fila) { position: relative; width: 132px; height: 92px; margin: 2px auto 10px; border: 1px solid var(--borde); border-radius: 3px; background: var(--fondo); }
  .centro { position: absolute; inset: 32px 44px; border: 1px solid var(--borde); background: var(--superficie); }
  .lado { position: absolute; padding: 0; border: 1px dashed var(--borde); background: none; cursor: pointer; }
  .lado:hover { background: var(--resalte); }
  .lado[aria-pressed='true'] { border: 1px solid var(--acento); background: var(--acento); }
  .lado.arriba, .lado.abajo { left: 58px; width: 14px; height: 28px; }
  .lado.arriba { top: 2px; }
  .lado.abajo { bottom: 2px; }
  .lado.izquierda, .lado.derecha { top: 38px; width: 40px; height: 14px; }
  .lado.izquierda { left: 2px; }
  .lado.derecha { right: 2px; }
  .estira { position: absolute; inset: 0; display: grid; place-items: center; color: var(--acento); font-style: normal; pointer-events: none; }
  .estira.h { translate: -8px; }
  .estira.v { translate: 8px; }
  .descripcion { flex: none; height: 66px; padding: 6px 10px; overflow: auto; border-top: 1px solid var(--linea); background: var(--fondo); }
  .descripcion p, .nada { color: var(--tenue); }
  .nada { padding: 14px; }
  .error { grid-column: 1 / -1; padding: 2px 8px 4px 22px; }
</style>
