<script lang="ts">
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import type { Opcion } from '../nucleo/ListaMenu.svelte'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { MOTORES, type Consulta, type Formulario, type Modulo, type Tabla } from '../nucleo/modelo'
  import type { Informe } from '../nucleo/reporte'
  import { ide, type Arrastre } from './estado.svelte'
  import { cantidad, duplicarTabla, eliminarTabla, iconoCampo, pedirNombreTabla, registros, vaciarTabla } from './tablas'

  interface Props {
    alArrastrar: (e: PointerEvent, d: Arrastre) => void
    alColocar: (d: Arrastre) => void
    alConfigurar: (que: 'aplicacion' | 'conexion' | 'variables') => void
  }
  let { alArrastrar, alColocar, alConfigurar }: Props = $props()
  const p = $derived(ide.proyecto!)
  const v = $derived(ide.vista)
  let menu = $state<{ f: Formulario; x: number; y: number } | null>(null)
  let menuInforme = $state<{ i: Informe; x: number; y: number } | null>(null)
  function hacerInforme(q: Opcion) {
    const i = menuInforme!.i
    if (q.id === 'abrir') ide.mostrar({ que: 'informe', id: i.id })
    else if (q.id === 'previa') {
      ide.mostrar({ que: 'informe', id: i.id })
      ide.previa = true
    } else if (q.id === 'duplicar') ide.duplicarInforme(i)
    else ide.eliminarInforme(i)
  }

  const o = (id: string, texto: string, icono?: string, activo = true): Opcion => ({ id, texto, icono, activo })
  function hacer(q: Opcion) {
    const f = menu!.f
    const que: Record<string, () => unknown> = {
      abrir: () => ide.mostrar({ que: 'formulario', id: f.id }),
      codigo: () => ide.verCodigo(f.id),
      inicio: () => ide.cambiar(() => (p.inicio = f.id)),
      duplicar: () => ide.duplicarFormulario(f),
      eliminar: () => ide.eliminarFormulario(f),
    }
    que[q.id]?.()
  }
  let menuModulo = $state<{ m: Modulo; x: number; y: number } | null>(null)
  function hacerModulo(q: Opcion) {
    if (q.id === 'abrir') ide.verCodigo(menuModulo!.m.id)
    else ide.eliminarModulo(menuModulo!.m)
  }
  let menuTabla = $state<{ t: Tabla; x: number; y: number } | null>(null)
  let menuConsulta = $state<{ c: Consulta; x: number; y: number } | null>(null)
  function hacerTabla(q: Opcion) {
    const t = menuTabla!.t
    const que: Record<string, () => unknown> = {
      abrir: () => ide.mostrar({ que: 'tabla', nombre: t.nombre }),
      pantallas: () => ide.generar(t),
      informe: () => (ide.creandoInforme = { tabla: t.nombre }),
      consulta: () => ide.nuevaConsulta(t.nombre),
      importar: () => (ide.importando = { tabla: t.nombre }),
      exportar: () => (ide.exportando = { tabla: t.nombre }),
      nombre: () => pedirNombreTabla(t),
      duplicar: () => duplicarTabla(t),
      vaciar: () => vaciarTabla(t),
      eliminar: () => eliminarTabla(t),
    }
    que[q.id]?.()
  }
  function hacerConsulta(q: Opcion) {
    const c = menuConsulta!.c
    const que: Record<string, () => unknown> = {
      abrir: () => ide.mostrar({ que: 'consulta', id: c.id }),
      informe: () => (ide.creandoInforme = { tabla: c.nombre }),
      duplicar: () => ide.duplicarConsulta(c),
      eliminar: () => ide.eliminarConsulta(c),
    }
    que[q.id]?.()
  }
  // Los registros se cuentan cuando la base lleva un momento quieta.
  $effect(() => {
    void [ide.refresco, ide.tablas]
    const reloj = setTimeout(() => ide.contar(), 400)
    return () => clearTimeout(reloj)
  })
  const entrantes = (t: Tabla) => ide.propias.flatMap((o) => o.columnas.filter((c) => c.referencia === t.nombre).map((c) => `${o.nombre}.${c.nombre}`))
  /** Vistas de la base que no son de este proyecto. */
  const ajenas = $derived(ide.tablas.filter((t) => t.vista && !p.consultas?.some((c) => c.nombre === t.nombre)))
  const colocar = (e: KeyboardEvent, d: Arrastre) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    alColocar(d)
  }
</script>

<div class="explorador">
  <div class="barra" role="toolbar">
    <button title="Formulario nuevo" aria-label="Formulario nuevo" onclick={() => ide.nuevoFormulario()}><Icono nombre="formulario" /></button>
    <button title="Informe nuevo" aria-label="Informe nuevo" onclick={() => (ide.creandoInforme = {})}><Icono nombre="reporte" /></button>
    <button title="Procedimiento nuevo" aria-label="Procedimiento nuevo" onclick={() => ide.nuevoProcedimiento()}><Icono nombre="procedimiento" /></button>
    <button title="Tabla nueva" aria-label="Tabla nueva" disabled={!ide.conectado} onclick={() => ide.mostrar({ que: 'tabla_nueva' })}><Icono nombre="tabla" /></button>
    <button title="Consulta nueva" aria-label="Consulta nueva" disabled={!ide.propias.length} onclick={() => ide.nuevaConsulta()}><Icono nombre="consulta" /></button>
    <button title="Base de datos: copias, importar y mantenimiento" aria-label="Administrar la base de datos" disabled={!ide.conectado} onclick={() => ide.mostrar({ que: 'base' })}><Icono nombre="base" /></button>
    <button title="Volver a leer las tablas" aria-label="Actualizar" disabled={!ide.conectado} onclick={() => ide.leerTablas().catch((e) => notar(mensajeError(e), 'error'))}><Icono nombre="actualizar" /></button>
    <button title="Propiedades de la aplicación" aria-label="Propiedades de la aplicación" onclick={() => alConfigurar('aplicacion')}><Icono nombre="propiedades" /></button>
  </div>
  <div class="arbol">
    <button class="item raiz" ondblclick={() => alConfigurar('aplicacion')}>{#if p.icono}<img src={p.icono} alt="" />{:else}<Icono nombre="proyecto" />{/if}<span>{p.nombre}</span></button>
    <details open class="formularios">
      <summary><Icono nombre="abrir" />Formularios</summary>
      {#each p.formularios as f (f.id)}
        <button class="item" aria-current={ide.formulario?.id === f.id} onclick={() => ide.mostrar({ que: 'formulario', id: f.id })}
          onkeydown={(e) => { if (e.key === 'Delete') ide.eliminarFormulario(f) }}
          oncontextmenu={(e) => { e.preventDefault(); menu = { f, x: e.clientX, y: e.clientY } }}>
          <Icono nombre="formulario" /><span>{f.nombre}</span>{#if p.inicio === f.id}<small title="Formulario de inicio"><Icono nombre="inicio" medida={14} /></small>{/if}
        </button>
      {:else}<p>Todavía no hay formularios.</p>{/each}
    </details>
    <details open class="informes">
      <summary><Icono nombre="abrir" />Informes</summary>
      {#each p.informes ?? [] as i (i.id)}
        <button class="item" aria-current={ide.informe?.id === i.id} onclick={() => ide.mostrar({ que: 'informe', id: i.id })}
          onkeydown={(e) => { if (e.key === 'Delete') ide.eliminarInforme(i) }}
          oncontextmenu={(e) => { e.preventDefault(); menuInforme = { i, x: e.clientX, y: e.clientY } }}><Icono nombre="reporte" /><span>{i.nombre}</span></button>
      {:else}<p>Todavía no hay informes.</p>{/each}
    </details>
    <details open class="procedimientos">
      <summary><Icono nombre="abrir" />Procedimientos</summary>
      {#each p.procedimientos ?? [] as q (q.id)}
        <button class="item" aria-current={ide.procedimiento?.id === q.id} title="Supr: eliminar" onclick={() => ide.mostrar({ que: 'procedimiento', id: q.id })} onkeydown={(e) => { if (e.key === 'Delete') ide.eliminarProcedimiento(q) }}><Icono nombre="procedimiento" /><span>{q.nombre}</span></button>
      {/each}
      <button class="item" ondblclick={() => alConfigurar('variables')} onkeydown={(e) => { if (e.key === 'Enter') alConfigurar('variables') }} title="Doble clic para editarlas"><Icono nombre="variable" /><span>Variables de la aplicación ({p.variables?.length ?? 0})</span></button>
    </details>
    {#if ide.conCodigo}
      <details open class="modulos">
        <summary><Icono nombre="abrir" />Módulos y clases</summary>
        {#each p.modulos ?? [] as m (m.id)}
          <button class="item" data-modulo={m.nombre} aria-current={ide.unidad?.id === m.id} title={m.clase === 'clase' ? 'Clase' : 'Módulo'} onclick={() => ide.verCodigo(m.id)}
            onkeydown={(e) => { if (e.key === 'Delete') ide.eliminarModulo(m) }} oncontextmenu={(e) => { e.preventDefault(); menuModulo = { m, x: e.clientX, y: e.clientY } }}><Icono nombre={m.clase === 'clase' ? 'clase' : 'codigo'} /><span>{m.nombre}</span></button>
        {/each}
        <button class="item nuevo" onclick={() => ide.nuevoModulo('modulo')}><Icono nombre="mas" medida={13} /><span>Módulo nuevo</span></button>
        <button class="item nuevo" onclick={() => ide.nuevoModulo('clase')}><Icono nombre="mas" medida={13} /><span>Clase nueva</span></button>
      </details>
    {/if}
    <details open class="tablas">
      <summary><Icono nombre="base" />{p.conexion ? MOTORES[p.conexion.motor].nombre : 'Base de datos'}</summary>
      {#each ide.propias as t (t.nombre)}
        {const d = $derived({ que: 'tabla', tabla: t.nombre } as const)}
        <details>
          <summary>
            <button class="item" aria-current={v?.que === 'tabla' && v.nombre === t.nombre} data-tabla={t.nombre}
              oncontextmenu={(e) => { e.preventDefault(); menuTabla = { t, x: e.clientX, y: e.clientY } }}
              onpointerdown={(e) => alArrastrar(e, d)} onclick={(e) => { e.preventDefault(); ide.mostrar({ que: 'tabla', nombre: t.nombre }) }}><Icono nombre="tabla" /><span>{t.nombre}</span>{#if ide.recuentos[t.nombre] !== undefined}<small class="cuantos" title={registros(ide.recuentos[t.nombre])}>{cantidad(ide.recuentos[t.nombre])}</small>{/if}</button>
          </summary>
          {#each t.columnas as c (c.nombre)}
            {const dc = $derived({ que: 'campo', tabla: t.nombre, campo: c.nombre } as const)}
            <button class="item campo-tabla" disabled={!ide.formulario && !ide.informe} title={ide.informe ? 'Arrástralo al informe' : 'Arrástralo al formulario'} onpointerdown={(e) => alArrastrar(e, dc)} ondblclick={() => alColocar(dc)} onkeydown={(e) => colocar(e, dc)}>
              <Icono nombre={iconoCampo(c)} medida={14} /><span>{c.nombre}</span>
            </button>
          {/each}
          {const relaciones = $derived([...t.columnas.filter((c) => c.referencia).map((c) => `${c.nombre} → ${c.referencia}`), ...entrantes(t).map((r) => `${r} → aquí`)])}
          {#if relaciones.length}
            <details class="rama"><summary>Relaciones ({relaciones.length})</summary>{#each relaciones as r (r)}<div class="ramita"><Icono nombre="enlace" medida={13} /><span title={r}>{r}</span></div>{/each}</details>
          {/if}
          {#if t.indices?.length}
            <details class="rama"><summary>Índices ({t.indices.length})</summary>{#each t.indices as i (i.nombre)}<div class="ramita"><Icono nombre={i.unico ? 'candado' : 'buscar'} medida={13} /><span title={i.nombre}>{i.especial ? i.nombre : i.columnas.join(', ')}</span></div>{/each}</details>
          {/if}
        </details>
      {:else}
        {#if ide.conectado}<p>Crea la primera tabla para guardar datos.</p>
        {:else}<button class="item conectar" onclick={() => alConfigurar('conexion')}>Sin conexión. Conectar…</button>{/if}
      {/each}
    </details>
    {#if p.consultas?.length || ajenas.length}
      <details open class="consultas">
        <summary><Icono nombre="abrir" />Consultas</summary>
        {#each p.consultas ?? [] as c (c.id)}
          {const d = $derived({ que: 'tabla', tabla: c.nombre } as const)}
          <button class="item" data-consulta={c.nombre} aria-current={ide.consulta?.id === c.id} onpointerdown={(e) => alArrastrar(e, d)} onclick={() => ide.mostrar({ que: 'consulta', id: c.id })}
            onkeydown={(e) => { if (e.key === 'Delete') ide.eliminarConsulta(c) }} oncontextmenu={(e) => { e.preventDefault(); menuConsulta = { c, x: e.clientX, y: e.clientY } }}>
            <Icono nombre="consulta" /><span>{c.nombre}</span>{#if ide.fallosConsultas[c.id]}<small title={ide.fallosConsultas[c.id]}><Icono nombre="aviso" medida={14} /></small>{/if}
          </button>
        {/each}
        {#each ajenas as t (t.nombre)}
          {const d = $derived({ que: 'tabla', tabla: t.nombre } as const)}
          <button class="item" title="Está en la base, pero no es de este proyecto" aria-current={v?.que === 'tabla' && v.nombre === t.nombre} onpointerdown={(e) => alArrastrar(e, d)} onclick={() => ide.mostrar({ que: 'tabla', nombre: t.nombre })}><Icono nombre="consulta" /><span>{t.nombre}</span></button>
        {/each}
      </details>
    {/if}
  </div>
</div>
{#if menu}
  <MenuContextual x={menu.x} y={menu.y} alElegir={hacer} alCerrar={() => setTimeout(() => (menu = null))}
    opciones={[o('abrir', 'Abrir', 'abrir'), ...(ide.conCodigo ? [o('codigo', 'Ver código', 'codigo')] : []), o('inicio', 'Usar como inicio', 'inicio', p.inicio !== menu.f.id), o('duplicar', 'Duplicar', 'copiar'), o('s', '-'), o('eliminar', 'Eliminar', 'eliminar')]} />
{/if}
{#if menuInforme}
  <MenuContextual x={menuInforme.x} y={menuInforme.y} alElegir={hacerInforme} alCerrar={() => setTimeout(() => (menuInforme = null))}
    opciones={[o('abrir', 'Abrir', 'abrir'), o('previa', 'Vista previa', 'reporte', ide.conectado && !!menuInforme.i.tabla), o('duplicar', 'Duplicar', 'copiar'), o('s', '-'), o('eliminar', 'Eliminar', 'eliminar')]} />
{/if}
{#if menuModulo}
  <MenuContextual x={menuModulo.x} y={menuModulo.y} alElegir={hacerModulo} alCerrar={() => setTimeout(() => (menuModulo = null))} opciones={[o('abrir', 'Abrir', 'abrir'), o('s', '-'), o('eliminar', 'Eliminar', 'eliminar')]} />
{/if}

{#if menuTabla}
  <MenuContextual x={menuTabla.x} y={menuTabla.y} alElegir={hacerTabla} alCerrar={() => setTimeout(() => (menuTabla = null))}
    opciones={[o('abrir', 'Abrir', 'abrir'), o('pantallas', 'Generar pantallas', 'formulario'), o('informe', 'Crear informe', 'reporte'), o('consulta', 'Consulta nueva con esta tabla', 'consulta'), o('s1', '-'), o('importar', 'Importar…', 'importar'), o('exportar', 'Exportar…', 'descargar'), o('s2', '-'), o('nombre', 'Cambiar el nombre…', 'editar'), o('duplicar', 'Duplicar…', 'copiar'), o('vaciar', 'Vaciar…', 'papelera'), o('eliminar', 'Eliminar…', 'eliminar')]} />
{/if}
{#if menuConsulta}
  <MenuContextual x={menuConsulta.x} y={menuConsulta.y} alElegir={hacerConsulta} alCerrar={() => setTimeout(() => (menuConsulta = null))}
    opciones={[o('abrir', 'Abrir', 'abrir'), o('informe', 'Crear informe', 'reporte', !ide.fallosConsultas[menuConsulta.c.id]), o('duplicar', 'Duplicar', 'copiar'), o('s', '-'), o('eliminar', 'Eliminar', 'eliminar')]} />
{/if}

<style>
  .explorador { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; }
  .barra { display: flex; flex: none; gap: 1px; padding: 3px 6px; border-bottom: 1px solid var(--linea); }
  .barra button { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .barra button:hover:not(:disabled) { background: var(--resalte); }
  .barra button:disabled { opacity: 0.4; }
  .arbol { flex: 1; min-height: 0; padding: 4px; overflow: auto; }
  .item { display: flex; align-items: center; gap: 6px; width: 100%; height: 24px; padding: 0 6px; border: 0; border-radius: 3px; background: none; text-align: left; cursor: pointer; }
  .item:hover:not(:disabled) { background: var(--fondo); }
  .item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item small { margin-left: auto; line-height: 0; }
  .item[aria-current='true'] { background: var(--resalte); color: var(--acento); font-weight: 500; }
  .raiz { font-weight: 700; }
  .raiz img { width: 16px; height: 16px; object-fit: contain; }
  summary { display: flex; align-items: center; gap: 6px; height: 24px; list-style: none; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: '▸'; flex: none; width: 12px; color: var(--tenue); text-align: center; }
  details[open] > summary::before { content: '▾'; }
  .formularios > .item, .informes > .item, .procedimientos > .item, .modulos > .item, .consultas > .item { padding-left: 24px; }
  .item.nuevo { color: var(--tenue); }
  .cuantos { padding-left: 8px; color: var(--tenue); font-size: 11.5px; font-variant-numeric: tabular-nums; line-height: inherit; }
  .rama { padding-left: 28px; color: var(--tenue); }
  .ramita { display: flex; align-items: center; gap: 6px; height: 22px; padding-left: 16px; }
  .ramita span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tablas > details { padding-left: 14px; }
  .campo-tabla { padding-left: 34px; color: var(--tenue); cursor: grab; }
  .conectar { padding-left: 24px; color: var(--acento); }
  p { padding: 4px 24px; color: var(--tenue); }
</style>
