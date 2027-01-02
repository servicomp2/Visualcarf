<script lang="ts">
  import { listaEn, ramas, type Ruta } from '../nucleo/acciones'
  import Icono from '../nucleo/Icono.svelte'
  import { CATALOGO, type Accion, type Asignacion, type Condiciones, type Control } from '../nucleo/modelo'
  import CampoValor from './CampoValor.svelte'
  import Asignaciones from './Asignaciones.svelte'
  import EditorCondiciones from './EditorCondiciones.svelte'
  import { ide } from './estado.svelte'
  import ListaAcciones from './ListaAcciones.svelte'
  import { MODOS } from './informes'
  import { ACCIONES, CLASES, CUENTAS, ENTRADAS, OPERACIONES } from './logica'
  import { funcionesDe } from './escritura'
  import SelectorDato from './SelectorDato.svelte'

  interface Props {
    lista: Accion[]
    ruta: Ruta
    /** Números de las acciones que la contienen: «2.1.». */
    prefijo?: string
    bucles?: string[]
    /** Hace un cambio sobre una copia de la lista entera. */
    editar: (cambio: (raiz: Accion[]) => void) => void
    alMover: (ruta: Ruta, d: 1 | -1) => void
    /** Número de la acción en la que está parada la aplicación. */
    parada?: string
  }
  let { lista, ruta, prefijo = '', bucles = [], editar, alMover, parada = '' }: Props = $props()
  const p = $derived(ide.proyecto!)
  const f = $derived(ide.contexto)

  function controles(tipo: Accion['tipo']): Control[] {
    return f.controles.filter((c) => {
      const ficha = CATALOGO[c.tipo]
      if (tipo === 'poner' || tipo === 'cuenta' || tipo === 'llamar' || tipo === 'codigo' || tipo === 'crear_registro') return ficha.dato || c.texto !== undefined || c.tipo === 'pestanas'
      if (tipo === 'pedir') return ficha.dato || c.texto !== undefined
      if (tipo === 'sumar' || tipo === 'calcular') return ['numero', 'progreso', 'deslizador', 'texto', 'etiqueta'].includes(c.tipo)
      if (tipo === 'mostrar' || tipo === 'ocultar') return !['temporizador', 'menu_contextual'].includes(c.tipo)
      if (tipo === 'marcar_error') return ficha.dato
      if (tipo === 'enfocar') return (ficha.dato && c.tipo !== 'progreso') || c.tipo === 'boton'
      return ficha.dato || ['boton', 'enlace', 'temporizador', 'navegador', 'menu', 'menu_contextual', 'barra_herramientas', 'pestanas'].includes(c.tipo)
    })
  }
  const CON_VARIABLES: Accion['tipo'][] = ['poner', 'sumar', 'calcular', 'pedir', 'crear_registro', 'cuenta', 'llamar', 'codigo']
  const modulos = $derived((p.modulos ?? []).filter((m) => m.clase === 'modulo').map((m) => ({ nombre: m.nombre, funciones: funcionesDe(m.codigo) })))
  const sin = (): Condiciones => ({ unir: 'todas', lista: [] })
  function nueva(tipo: Accion['tipo']): Accion {
    const control = controles(tipo)[0]?.id ?? ''
    const tabla = ide.propias[0]?.nombre ?? ''
    switch (tipo) {
      case 'abrir': return { tipo, formulario: p.formularios.find((o) => o !== f)?.id ?? f.id }
      case 'informe': return { tipo, informe: p.informes?.[0]?.id ?? '', modo: 'ver', filtro: sin() }
      case 'mensaje': return { tipo, texto: 'Listo', clase: 'informacion' }
      case 'notificar': return { tipo, texto: 'Listo', clase: 'exito' }
      case 'notificar_sistema': return { tipo, titulo: p.nombre, texto: 'Listo' }
      case 'preguntar': return { tipo, texto: '¿Quieres continuar?', si: 'Sí', no: 'No', entonces: [], sino: [] }
      case 'pedir': return { tipo, texto: 'Escribe el dato', entrada: 'texto', opciones: [], inicial: '', obligatorio: true, control, cancelar: [] }
      case 'poner': return { tipo, control, valor: '' }
      case 'sumar': return { tipo, control, valor: '1' }
      case 'calcular': return { tipo, control, a: '', operacion: '*', b: '' }
      case 'marcar_error': return { tipo, control, texto: 'Revisa este dato.' }
      case 'mostrar': case 'ocultar': case 'activar': case 'desactivar': case 'enfocar': return { tipo, control }
      case 'si': return { tipo, condiciones: sin(), entonces: [], sino: [] }
      case 'repetir': return { tipo, veces: '3', acciones: [] }
      case 'mientras': return { tipo, condiciones: sin(), acciones: [] }
      case 'transaccion': return { tipo, acciones: [], error: [] }
      case 'crear_registro': return { tipo, tabla, valores: [], control: '' }
      case 'cambiar_registros': return { tipo, tabla, filtro: sin(), valores: [] }
      case 'borrar_registros': return { tipo, tabla, filtro: sin() }
      case 'buscar': return { tipo, tabla, filtro: sin(), entonces: [], sino: [] }
      case 'cuenta': return { tipo, tabla, filtro: sin(), calculo: 'contar', campo: '', control }
      case 'llamar': return { tipo, procedimiento: p.procedimientos?.find((o) => o.id !== ide.procedimiento?.id)?.id ?? '', datos: [], control: '' }
      case 'codigo': {
        const m = modulos.find((m) => m.funciones.length)
        return { tipo, modulo: m?.nombre ?? '', rutina: m?.funciones[0].nombre ?? '', datos: m?.funciones[0].parametros.map((q) => ({ nombre: q.nombre, valor: '' })) ?? [], control: '' }
      }
      case 'devolver': return { tipo, valor: '' }
      case 'por_cada': return { tipo, tabla, filtro: sin(), acciones: [] }
      case 'intentar': return { tipo, acciones: [], error: [{ tipo: 'mensaje', texto: '{error}', clase: 'error' }] }
      case 'esperar': return { tipo, ms: 1000 }
      default: return { tipo }
    }
  }
  const aqui = (cambio: (l: Accion[]) => void) => editar((raiz) => cambio(listaEn(raiz, ruta)))
  // Cada tipo tiene sus propios datos: quien llama solo cambia los del suyo.
  const en = (i: number, v: Record<string, unknown>) => aqui((l) => (l[i] = { ...l[i], ...v } as Accion))
  /** Al cambiar de tipo se conserva lo que sirva, sobre todo las acciones de dentro. */
  function cambiarTipo(i: number, tipo: Accion['tipo']) {
    aqui((l) => {
      const antes = l[i] as unknown as Record<string, unknown>
      const a = nueva(tipo) as unknown as Record<string, unknown>
      for (const k of ['condiciones', 'texto', 'titulo', 'entonces', 'sino', 'acciones']) if (k in a && antes[k] !== undefined) a[k] = antes[k]
      const dentro = ramas(l[i])[0]?.lista
      const primera = ramas(a as unknown as Accion)[0]
      if (dentro?.length && primera && !(primera.clave in antes)) a[primera.clave] = dentro
      l[i] = a as unknown as Accion
    })
  }
  /** Lo que se puede rellenar al abrir otro formulario. */
  const recibe = (id: string) => p.formularios.find((o) => o.id === id)?.controles.filter((c) => CATALOGO[c.tipo].dato || c.tipo === 'etiqueta').map((c) => c.nombre) ?? []
  const camposDe = (t: string) => ide.tablas.find((o) => o.nombre === t)?.columnas.filter((c) => !c.automatica).map((c) => c.nombre) ?? []
  /** Las acciones que solo tienen sentido con un formulario delante no se ofrecen en un procedimiento. */
  const DE_FORMULARIO: Accion['tipo'][] = ['guardar', 'validar', 'nuevo', 'eliminar', 'primero', 'anterior', 'siguiente', 'ultimo', 'marcar_error', 'mostrar', 'ocultar', 'activar', 'desactivar', 'enfocar', 'cerrar']
  const ofrecidas = $derived(ACCIONES.map(([g, l]) => [g, l.filter(([k]) => (ide.formulario ? k !== 'devolver' : !DE_FORMULARIO.includes(k)) && (k !== 'codigo' || modulos.length > 0 || lista.some((a) => a.tipo === k)))] as const).filter(([, l]) => l.length))
  const sencillas = ['guardar', 'eliminar']
</script>

<div class="lista">
  {#each lista as a, i (i)}
    {const n = $derived(`${prefijo}${i + 1}`)}
    {const cuerpo = $derived(ramas(a))}
    {const interior = $derived((a.tipo === 'por_cada' || a.tipo === 'buscar') && a.tabla ? [...bucles.filter((t) => t !== a.tabla), a.tabla] : bucles)}
    <div class={['accion', { bloque: cuerpo.length, pausa: a.pausa, aqui: parada === n }]} data-accion={n}>
      <div class="cabeza">
        <button type="button" class="punto" aria-pressed={!!a.pausa} title="Pausar aquí al depurar" aria-label="Pausar en la acción {n}" onclick={() => en(i, { pausa: a.pausa ? undefined : true })}></button>
        <span class="n">{n}</span>
        <select class="campo" aria-label="Acción {n}" value={a.tipo} onchange={(e) => cambiarTipo(i, e.currentTarget.value as Accion['tipo'])}>
          {#each ofrecidas as [g, l] (g)}
            <optgroup label={g}>{#each l as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>
          {/each}
        </select>
        <button type="button" title="Subir. Entra y sale de los bloques" aria-label="Subir acción {n}" disabled={!ruta.length && i === 0} onclick={() => alMover([...ruta, i], -1)}><Icono nombre="arriba" medida={14} /></button>
        <button type="button" title="Bajar. Entra y sale de los bloques" aria-label="Bajar acción {n}" disabled={!ruta.length && i === lista.length - 1} onclick={() => alMover([...ruta, i], 1)}><Icono nombre="abajo" medida={14} /></button>
        <button type="button" title="Duplicar" aria-label="Duplicar acción {n}" onclick={() => aqui((l) => l.splice(i + 1, 0, structuredClone(l[i])))}><Icono nombre="copiar" medida={14} /></button>
        <button type="button" title="Quitar" aria-label="Quitar acción {n}" onclick={() => aqui((l) => l.splice(i, 1))}><Icono nombre="eliminar" medida={14} /></button>
      </div>
      <div class="datos">
        {#if a.tipo === 'calcular'}
          <CampoValor valor={a.a} {bucles} etiqueta="Primer valor" placeholder="Primer valor" alCambiar={(v) => en(i, { a: v })} />
          <select class="campo corto" aria-label="Operación" value={a.operacion} onchange={(e) => en(i, { operacion: e.currentTarget.value })}>{#each OPERACIONES as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
          <CampoValor valor={a.b} {bucles} etiqueta="Segundo valor" placeholder="Segundo valor" alCambiar={(v) => en(i, { b: v })} />
        {:else if a.tipo === 'abrir'}
          <select class="campo" aria-label="Formulario" value={a.formulario} onchange={(e) => en(i, { formulario: e.currentTarget.value })}>
            {#each p.formularios as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
          </select>
          {#if p.formularios.find((o) => o.id === a.formulario)?.tabla}<CampoValor valor={a.clave ?? ''} {bucles} etiqueta="Registro que se abre" placeholder="Registro: vacío, uno nuevo" alCambiar={(clave) => en(i, { clave: clave || undefined })} />{/if}
          <Asignaciones lista={a.datos ?? []} nombres={recibe(a.formulario)} libre {bucles} anadir="Pasar un dato" alCambiar={(datos: Asignacion[]) => en(i, { datos: datos.length ? datos : undefined })} />
        {:else if a.tipo === 'informe'}
          {const inf = $derived(p.informes?.find((q) => q.id === a.informe))}
          <select class="campo" aria-label="Informe" value={a.informe} onchange={(e) => en(i, { informe: e.currentTarget.value, filtro: sin() })}>
            {#each p.informes ?? [] as o (o.id)}<option value={o.id}>{o.nombre}</option>{:else}<option value="">No hay informes</option>{/each}
          </select>
          <select class="campo corto" aria-label="Qué se hace con el informe" value={a.modo} onchange={(e) => en(i, { modo: e.currentTarget.value })}>{#each MODOS as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
          {#if inf?.tabla}<EditorCondiciones condiciones={a.filtro} tabla={inf.tabla} {bucles} alCambiar={(filtro) => en(i, { filtro })} />{/if}
        {:else if a.tipo === 'si' || a.tipo === 'mientras'}
          <EditorCondiciones condiciones={a.condiciones} {bucles} alCambiar={(condiciones) => en(i, { condiciones })} />
        {:else if a.tipo === 'repetir'}
          <label class="linea">Veces<CampoValor valor={a.veces} {bucles} etiqueta="Veces" alCambiar={(veces) => en(i, { veces })} /></label>
        {:else if a.tipo === 'por_cada'}
          <select class="campo" aria-label="Tabla que se recorre" value={a.tabla} onchange={(e) => en(i, { tabla: e.currentTarget.value, filtro: sin() })}>
            {#each ide.tablas as t (t.nombre)}<option>{t.nombre}</option>{:else}<option value="">No hay tablas</option>{/each}
            {#if a.tabla && !ide.tablas.some((t) => t.nombre === a.tabla)}<option>{a.tabla}</option>{/if}
          </select>
          <EditorCondiciones condiciones={a.filtro} tabla={a.tabla} {bucles} alCambiar={(filtro) => en(i, { filtro })} />
        {:else if a.tipo === 'crear_registro' || a.tipo === 'cambiar_registros' || a.tipo === 'borrar_registros' || a.tipo === 'buscar' || a.tipo === 'cuenta'}
          {#if a.tipo === 'cuenta'}
            <select class="campo corto" aria-label="Qué se calcula" value={a.calculo} onchange={(e) => en(i, { calculo: e.currentTarget.value })}>{#each CUENTAS as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
          {/if}
          <select class="campo" aria-label="Tabla" value={a.tabla} onchange={(e) => en(i, { tabla: e.currentTarget.value, ...('filtro' in a ? { filtro: sin() } : {}), ...('valores' in a ? { valores: [] } : {}), ...(a.tipo === 'cuenta' ? { campo: '' } : {}) })}>
            {#each ['buscar', 'cuenta'].includes(a.tipo) ? ide.tablas : ide.propias as t (t.nombre)}<option>{t.nombre}</option>{:else}<option value="">No hay tablas</option>{/each}
            {#if a.tabla && !ide.tablas.some((t) => t.nombre === a.tabla)}<option>{a.tabla}</option>{/if}
          </select>
          {#if a.tipo === 'cuenta' && a.calculo !== 'contar'}
            <select class="campo" aria-label="Campo que se calcula" aria-invalid={!a.campo} value={a.campo} onchange={(e) => en(i, { campo: e.currentTarget.value })}>
              <option value="">Elegir campo…</option>
              {#each ide.tablas.find((t) => t.nombre === a.tabla)?.columnas.filter((k) => ['entero', 'decimal'].includes(k.tipo) || (['minimo', 'maximo'].includes(a.calculo) && k.tipo.startsWith('fecha'))) ?? [] as k (k.nombre)}<option>{k.nombre}</option>{/each}
            </select>
          {/if}
          {#if 'filtro' in a}<EditorCondiciones condiciones={a.filtro} tabla={a.tabla} {bucles} alCambiar={(filtro) => en(i, { filtro })} />{/if}
          {#if (a.tipo === 'cambiar_registros' || a.tipo === 'borrar_registros') && !a.filtro.lista.length}<p class="ojo">Sin condiciones, {a.tipo === 'borrar_registros' ? 'se borran' : 'cambian'} todos los registros.</p>{/if}
          {#if 'valores' in a}<Asignaciones lista={a.valores} nombres={camposDe(a.tabla)} bucles={a.tipo === 'cambiar_registros' ? [...bucles.filter((t) => t !== a.tabla), a.tabla] : bucles} anadir="Poner un campo" alCambiar={(valores: Asignacion[]) => en(i, { valores })} />{/if}
        {:else if a.tipo === 'llamar'}
          {const proc = $derived(p.procedimientos?.find((o) => o.id === a.procedimiento))}
          <select class="campo" aria-label="Procedimiento" aria-invalid={!proc} value={a.procedimiento} onchange={(e) => en(i, { procedimiento: e.currentTarget.value, datos: [] })}>
            {#each p.procedimientos ?? [] as o (o.id)}<option value={o.id}>{o.nombre}</option>{:else}<option value="">No hay procedimientos</option>{/each}
          </select>
          {#each proc?.parametros ?? [] as q (q)}
            <label class="linea">{q}<CampoValor valor={a.datos.find((d) => d.nombre === q)?.valor ?? ''} {bucles} etiqueta={q} alCambiar={(valor) => en(i, { datos: [...a.datos.filter((d) => d.nombre !== q), { nombre: q, valor }] })} /></label>
          {/each}
        {:else if a.tipo === 'codigo'}
          {const clave = $derived(`${a.modulo}.${a.rutina}`)}
          {const hay = $derived(modulos.some((m) => m.nombre === a.modulo && m.funciones.some((r) => r.nombre === a.rutina)))}
          <select class="campo" aria-label="Función" aria-invalid={!hay} value={clave} onchange={(e) => {
            const [modulo, rutina] = e.currentTarget.value.split('.')
            const r = modulos.find((m) => m.nombre === modulo)?.funciones.find((r) => r.nombre === rutina)
            en(i, { modulo, rutina, datos: r?.parametros.map((q) => ({ nombre: q.nombre, valor: '' })) ?? [] })
          }}>
            {#if !hay}<option value={clave}>{a.rutina ? `${clave} (no disponible)` : 'Ningún módulo tiene funciones públicas'}</option>{/if}
            {#each modulos as m (m.nombre)}{#if m.funciones.length}<optgroup label={m.nombre}>{#each m.funciones as r (r.nombre)}<option value="{m.nombre}.{r.nombre}">{r.nombre}</option>{/each}</optgroup>{/if}{/each}
          </select>
          {#each a.datos as d, k (k)}
            <label class="linea">{d.nombre}<CampoValor valor={d.valor} {bucles} etiqueta={d.nombre} alCambiar={(valor) => en(i, { datos: a.datos.map((o, j) => (j === k ? { ...o, valor } : o)) })} /></label>
          {/each}
        {:else if a.tipo === 'esperar'}
          <label class="linea">Milisegundos<input class="campo" aria-label="Milisegundos" type="number" min="1" max="3600000" value={a.ms} onchange={(e) => en(i, { ms: Math.min(3_600_000, Math.max(1, Math.round(Number(e.currentTarget.value)) || 1000)) })} /></label>
        {:else if sencillas.includes(a.tipo)}
          <label class="linea marca"><input type="checkbox" checked={!(a as { callado?: boolean }).callado} onchange={(e) => en(i, { callado: !e.currentTarget.checked || undefined })} />{a.tipo === 'guardar' ? 'Avisar al terminar' : 'Pedir confirmación y avisar'}</label>
        {/if}

        {#if a.tipo === 'mensaje' || a.tipo === 'notificar'}
          <select class="campo corto" aria-label="Clase" value={a.clase ?? 'informacion'} onchange={(e) => en(i, { clase: e.currentTarget.value })}>{#each CLASES as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
        {/if}
        {#if 'texto' in a && a.tipo !== 'notificar' && a.tipo !== 'marcar_error'}
          <CampoValor valor={a.titulo ?? ''} {bucles} etiqueta="Título" placeholder="Título: {f.titulo}" alCambiar={(titulo) => en(i, { titulo })} />
        {/if}
        {#if 'control' in a}
          {#if ['calcular', 'pedir', 'cuenta'].includes(a.tipo)}<span class="rotulo">Guardar en</span>{:else if a.tipo === 'llamar' || a.tipo === 'codigo'}<span class="rotulo">Resultado en (opcional)</span>{:else if a.tipo === 'crear_registro'}<span class="rotulo">Guardar su clave en (opcional)</span>{/if}
          <SelectorDato valor={a.control} controles={controles(a.tipo)} variables={CON_VARIABLES.includes(a.tipo)} etiqueta="Control" opcional={a.tipo === 'llamar' || a.tipo === 'codigo' || a.tipo === 'crear_registro'} alCambiar={(control) => en(i, { control })} />
        {/if}
        {#if 'valor' in a}<CampoValor valor={a.valor} {bucles} etiqueta="Valor" placeholder="Valor" alCambiar={(valor) => en(i, { valor })} />{/if}
        {#if 'texto' in a}<CampoValor parrafo valor={a.texto} {bucles} etiqueta={a.tipo === 'preguntar' ? 'Pregunta' : 'Mensaje'} placeholder="Texto" alCambiar={(texto) => en(i, { texto })} />{/if}
        {#if a.tipo === 'preguntar'}
          <label class="linea">Aceptar<input class="campo" aria-label="Botón de aceptar" value={a.si} oninput={(e) => en(i, { si: e.currentTarget.value })} /></label>
          <label class="linea">Rechazar<input class="campo" aria-label="Botón de rechazar" value={a.no} oninput={(e) => en(i, { no: e.currentTarget.value })} /></label>
        {:else if a.tipo === 'pedir'}
          <select class="campo corto" aria-label="Qué se pide" value={a.entrada} onchange={(e) => en(i, { entrada: e.currentTarget.value })}>{#each ENTRADAS as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
          {#if a.entrada === 'lista'}
            <textarea class="campo" rows="3" aria-label="Opciones" placeholder="Opciones, una por línea" value={a.opciones.join('\n')} onchange={(e) => en(i, { opciones: [...new Set(e.currentTarget.value.split('\n').map((s) => s.trim()).filter(Boolean))] })}></textarea>
          {/if}
          <CampoValor valor={a.inicial} {bucles} etiqueta="Valor inicial" placeholder="Valor inicial" alCambiar={(inicial) => en(i, { inicial })} />
          <label class="linea marca"><input type="checkbox" checked={a.obligatorio} onchange={(e) => en(i, { obligatorio: e.currentTarget.checked })} />Obligatorio</label>
        {/if}
      </div>
      {#each cuerpo as r (r.clave)}
        <div class="rama" data-rama={r.clave}>
          <span class="titulo">{r.titulo}</span>
          <ListaAcciones lista={r.lista} ruta={[...ruta, i, r.clave]} prefijo="{n}{cuerpo.length > 1 ? 'ab'[cuerpo.indexOf(r)] : ''}." bucles={interior} {editar} {alMover} {parada} />
        </div>
      {/each}
    </div>
  {/each}
  <button type="button" class={ruta.length ? 'mas' : 'btn'} onclick={() => aqui((l) => l.push(nueva(!ruta.length && ide.formulario?.tabla ? 'guardar' : 'mensaje')))}><Icono nombre="mas" medida={ruta.length ? 12 : 16} />Añadir acción</button>
</div>

<style>
  .lista { display: grid; gap: 8px; min-width: 0; }
  .accion { display: grid; gap: 4px; min-width: 0; }
  .bloque { padding: 6px; border: 1px solid var(--linea); border-left: 3px solid var(--acento); border-radius: 4px; background: color-mix(in srgb, var(--acento) 4%, transparent); }
  .cabeza { display: flex; align-items: center; gap: 1px; }
  .punto { flex: none; width: 12px !important; }
  .punto::after { content: ''; width: 9px; height: 9px; border: 1px solid var(--borde); border-radius: 50%; opacity: 0.45; }
  .punto:is(:hover, :focus-visible)::after { opacity: 1; }
  .punto[aria-pressed='true']::after { opacity: 1; border-color: var(--error); background: var(--error); }
  .pausa > .cabeza { background: color-mix(in srgb, var(--error) 12%, transparent); border-radius: 3px; }
  .aqui > .cabeza { outline: 2px solid var(--i-ambar); border-radius: 3px; background: color-mix(in srgb, var(--i-ambar) 25%, transparent); }
  .ojo { color: var(--error); font-size: 12px; }
  .n { flex: none; min-width: 16px; padding-right: 3px; color: var(--tenue); font-size: 12px; }
  .cabeza select { flex: 1; min-width: 0; }
  .cabeza button { flex: none; display: grid; place-items: center; width: 21px; height: 26px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .cabeza button:hover:not(:disabled) { background: var(--resalte); }
  .cabeza button:disabled { opacity: 0.35; }
  /* En el panel estrecho cada dato ocupa su línea; en la ventana grande caben varios. */
  .datos { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding-left: 16px; min-width: 0; }
  .datos:empty { display: none; }
  .datos > :global(*) { flex: 1 1 200px; min-width: 0; }
  .datos > .corto { flex: 1 1 110px; }
  .datos > :global(.condiciones) { flex-basis: 100%; }
  .lista :global(.campo) { min-height: 26px; padding: 2px 6px; font-size: 13px; }
  .linea { display: flex; align-items: center; gap: 6px; font-size: 12.5px; }
  .linea > :global(.valor), .linea > .campo { flex: 1; min-width: 0; }
  .rotulo { flex: 0 0 auto !important; font-size: 12.5px; }
  .rama { display: grid; gap: 4px; margin-left: 8px; min-width: 0; }
  .titulo { color: var(--acento); font-size: 12px; font-weight: 600; }
  .btn { min-height: 28px; font-size: 13px; }
  .mas { justify-self: start; display: inline-flex; align-items: center; gap: 4px; padding: 3px 5px; border: 0; border-radius: 3px; background: none; color: var(--acento); font-size: 12.5px; cursor: pointer; }
  .mas:hover { background: var(--resalte); }
</style>
