<script lang="ts">
  import { campoVisible, columnasRejilla, relacionDe } from '../nucleo/generador'
  import { aTitulo, CATALOGO, type Accion, type Control, type Grafico, type Tabla } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  const p = $derived(ide.proyecto!)
  const f = $derived(ide.formulario!)
  const c = $derived(ide.elegidos.length === 1 ? ide.elegidos[0] : null)
  const tabla = $derived(ide.tablas.find((t) => t.nombre === f.tabla))
  const tablaPropia = $derived(ide.tablas.find((t) => t.nombre === c?.tabla))
  const indice = $derived(c ? f.controles.indexOf(c) : -1)
  const tipoGrupo = $derived(tablaPropia?.columnas.find((k) => k.nombre === c?.grafico?.grupo)?.tipo)

  const poner = <K extends keyof Control>(k: K, v: Control[K]) => ide.cambiar(() => (c![k] = v), `${c!.id}.${k}`)
  const texto = (e: Event) => (e.currentTarget as HTMLInputElement).value

  function numero(k: 'x' | 'y' | 'ancho' | 'alto', e: Event) {
    const n = Math.round(Number(texto(e)))
    const minimo = k === 'x' || k === 'y' ? 0 : 16
    if (Number.isFinite(n)) poner(k, Math.max(minimo, n))
    ;(e.currentTarget as HTMLInputElement).value = String(c![k])
  }

  let errorNombre = $state('')
  function renombrar(e: Event) {
    const nombre = texto(e).trim()
    errorNombre = !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nombre)
      ? 'Usa letras y números, sin espacios.'
      : f.controles.some((o) => o !== c && o.nombre.toLowerCase() === nombre.toLowerCase())
        ? 'Ya hay otro control con ese nombre.'
        : ''
    if (!errorNombre) poner('nombre', nombre)
  }
  $effect(() => {
    void c?.id
    errorNombre = ''
  })

  function elegirTabla(nombre: string) {
    const t = ide.tablas.find((t) => t.nombre === nombre)
    ide.cambiar(() => {
      c!.tabla = t?.nombre
      if (c!.tipo === 'rejilla') c!.columnas = t ? columnasRejilla(t, ide.tablas) : []
      if (c!.grafico) Object.assign(c!.grafico, { grupo: '', campo: null, periodo: null, relacion: undefined })
    })
  }

  function alternarColumna(t: Tabla, campo: string, si: boolean) {
    ide.cambiar(() => {
      if (!si) {
        c!.columnas = c!.columnas!.filter((k) => k.campo !== campo)
        return
      }
      const col = t.columnas.find((k) => k.nombre === campo)!
      const relacion = relacionDe(col, ide.tablas)
      c!.columnas!.push({ campo, titulo: aTitulo(campo), ...(relacion && { relacion }) })
    })
  }

  const cambiarGrafico = (v: Partial<Grafico>) => ide.cambiar(() => Object.assign(c!.grafico!, v), `${c!.id}.grafico`)
  function agrupar(campo: string) {
    const col = tablaPropia?.columnas.find((k) => k.nombre === campo)
    const fecha = col?.tipo === 'fecha' || col?.tipo === 'fecha_hora'
    cambiarGrafico({ grupo: campo, periodo: fecha ? 'mes' : null, relacion: col && relacionDe(col, ide.tablas) })
  }

  function relacionar(nombre: string) {
    const t = ide.tablas.find((t) => t.nombre === nombre)
    poner('relacion', t && { tabla: t.nombre, mostrar: campoVisible(t) })
  }

  const ACCIONES: Record<Accion['tipo'], string> = {
    guardar: 'Guardar el registro',
    nuevo: 'Empezar un registro nuevo',
    eliminar: 'Eliminar el registro',
    abrir: 'Abrir un formulario',
    cerrar: 'Cerrar este formulario',
    refrescar: 'Actualizar los datos',
    mensaje: 'Mostrar un mensaje',
  }
  const nuevaAccion = (t: string): Accion =>
    t === 'abrir'
      ? { tipo: 'abrir', formulario: p.formularios.find((o) => o !== f)?.id ?? f.id }
      : t === 'mensaje'
        ? { tipo: 'mensaje', texto: 'Listo' }
        : ({ tipo: t } as Accion)
  const LADOS = [['izquierda', 'Izquierda'], ['derecha', 'Derecha'], ['arriba', 'Arriba'], ['abajo', 'Abajo']] as const
</script>

{#snippet tablasDe(valor: string | null | undefined, al: (v: string) => void, nada = 'Ninguna')}
  <select class="campo" value={valor ?? ''} onchange={(e) => al(e.currentTarget.value)}>
    <option value="">{nada}</option>
    {#each ide.tablas as t (t.nombre)}<option>{t.nombre}</option>{/each}
    {#if valor && !ide.tablas.some((t) => t.nombre === valor)}<option value={valor}>{valor} (no disponible)</option>{/if}
  </select>
{/snippet}
{#snippet formularios(valor: string | null | undefined, al: (v: string) => void, nada: string | null)}
  <select class="campo" value={valor ?? ''} onchange={(e) => al(e.currentTarget.value)}>
    {#if nada !== null}<option value="">{nada}</option>{/if}
    {#each p.formularios as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
  </select>
{/snippet}
{#snippet marca(titulo: string, valor: boolean, al: (v: boolean) => void)}
  <label class="marca"><input type="checkbox" checked={valor} onchange={(e) => al(e.currentTarget.checked)} />{titulo}</label>
{/snippet}

<div class="propiedades">
  {#if ide.elegidos.length > 1}
    <h3>{ide.elegidos.length} controles</h3>
    <p class="ayuda">Se ajustan al primero que elegiste en el orden del formulario.</p>
    <div class="fila">
      <button class="btn" onclick={() => ide.alinear('izquierda')}>Alinear izquierda</button>
      <button class="btn" onclick={() => ide.alinear('arriba')}>Alinear arriba</button>
      <button class="btn" onclick={() => ide.alinear('ancho')}>Igualar ancho</button>
      <button class="btn" onclick={() => ide.alinear('alto')}>Igualar alto</button>
    </div>
  {:else if c}
    <h3>{CATALOGO[c.tipo].nombre}</h3>
    <label>Nombre<input class="campo" value={c.nombre} aria-invalid={!!errorNombre} onchange={renombrar} /></label>
    {#if errorNombre}<p class="error">{errorNombre}</p>{/if}

    {#if c.texto !== undefined}
      <label>{c.tipo === 'grafico' || c.tipo === 'panel' ? 'Título' : 'Texto'}<input class="campo" id="prop-texto" value={c.texto} oninput={(e) => poner('texto', texto(e))} /></label>
    {/if}
    {#if c.tipo === 'etiqueta' || c.tipo === 'boton'}
      <label>Estilo
        <select class="campo" value={c.estilo} onchange={(e) => poner('estilo', texto(e) as Control['estilo'])}>
          <option value="normal">Normal</option>
          {#if c.tipo === 'boton'}<option value="principal">Principal</option><option value="peligro">Peligro</option>
          {:else}<option value="titulo">Título</option><option value="secundario">Secundario</option>{/if}
        </select>
      </label>
    {/if}

    {#if CATALOGO[c.tipo].dato}
      <h4>Datos</h4>
      {#if tabla}
        <label>Campo de «{tabla.nombre}»
          <select class="campo" value={c.campo ?? ''} onchange={(e) => poner('campo', texto(e) || undefined)}>
            <option value="">Ninguno</option>
            {#each tabla.columnas as k (k.nombre)}<option>{k.nombre}</option>{/each}
          </select>
        </label>
      {:else}
        <p class="ayuda">Para guardar este dato, elige la tabla en las propiedades del formulario.</p>
      {/if}
      {#if c.tipo !== 'casilla'}
        {@render marca('Obligatorio', !!c.obligatorio, (v) => poner('obligatorio', v))}
        {#if !c.tipo.startsWith('fecha')}
          <label>Texto de ayuda<input class="campo" value={c.ayuda ?? ''} oninput={(e) => poner('ayuda', texto(e) || undefined)} /></label>
        {/if}
      {/if}
    {/if}
    {#if c.tipo === 'lista'}
      <label>Opciones desde la tabla{@render tablasDe(c.relacion?.tabla, relacionar, 'Escribirlas aquí')}</label>
      {#if c.relacion}
        <label>Mostrar
          <select class="campo" value={c.relacion.mostrar} onchange={(e) => poner('relacion', { ...c!.relacion!, mostrar: texto(e) })}>
            {#each ide.tablas.find((t) => t.nombre === c!.relacion!.tabla)?.columnas ?? [] as k (k.nombre)}<option>{k.nombre}</option>{/each}
          </select>
        </label>
      {:else}
        <label>Una opción por línea
          <textarea class="campo" rows="4" value={(c.opciones ?? []).join('\n')}
            onchange={(e) => poner('opciones', [...new Set(e.currentTarget.value.split('\n').map((s) => s.trim()).filter(Boolean))])}></textarea>
        </label>
      {/if}
    {/if}

    {#if c.tipo === 'rejilla' || c.tipo === 'grafico'}
      <h4>Datos</h4>
      <label>Tabla{@render tablasDe(c.tabla, elegirTabla, 'Elegir…')}</label>
    {/if}
    {#if c.tipo === 'rejilla'}
      {#if tablaPropia}
        <div class="columnas">
          <span>Columnas</span>
          {#each tablaPropia.columnas as k (k.nombre)}
            {const puesta = $derived(c.columnas?.find((q) => q.campo === k.nombre))}
            <div>
              <input type="checkbox" checked={!!puesta} aria-label="Mostrar {k.nombre}" onchange={(e) => alternarColumna(tablaPropia!, k.nombre, e.currentTarget.checked)} />
              {#if puesta}
                <input class="campo" value={puesta.titulo} aria-label="Título de {k.nombre}"
                  oninput={(e) => ide.cambiar(() => (puesta.titulo = texto(e)), `${c!.id}.${k.nombre}`)} />
              {:else}<span>{k.nombre}</span>{/if}
            </div>
          {/each}
        </div>
      {/if}
      {@render marca('Mostrar buscador', !!c.buscador, (v) => poner('buscador', v))}
      <label>Al hacer doble clic, abrir{@render formularios(c.alAbrir, (v) => poner('alAbrir', v || undefined), 'Nada')}</label>
    {/if}
    {#if c.grafico}
      {const g = $derived(c.grafico)}
      <label>Forma
        <select class="campo" id="prop-forma" value={g.forma} onchange={(e) => cambiarGrafico({ forma: texto(e) as Grafico['forma'] })}>
          <option value="barras">Barras</option><option value="horizontales">Barras horizontales</option><option value="lineas">Líneas</option>
          <option value="area">Área</option><option value="circular">Circular</option><option value="anillo">Anillo</option>
        </select>
      </label>
      {#if tablaPropia}
        <label>Agrupar por
          <select class="campo" value={g.grupo} onchange={(e) => agrupar(texto(e))}>
            <option value="">Elegir…</option>
            {#each tablaPropia.columnas as k (k.nombre)}<option>{k.nombre}</option>{/each}
          </select>
        </label>
        {#if tipoGrupo === 'fecha' || tipoGrupo === 'fecha_hora'}
          <label>Periodo
            <select class="campo" value={g.periodo ?? 'mes'} onchange={(e) => cambiarGrafico({ periodo: texto(e) as Grafico['periodo'] })}>
              <option value="dia">Día</option><option value="mes">Mes</option><option value="anio">Año</option>
            </select>
          </label>
        {/if}
        <label>Calcular
          <select class="campo" value={g.calculo} onchange={(e) => cambiarGrafico({ calculo: texto(e) as Grafico['calculo'] })}>
            <option value="contar">Cantidad de registros</option><option value="sumar">Suma</option><option value="promedio">Promedio</option>
            <option value="minimo">Mínimo</option><option value="maximo">Máximo</option>
          </select>
        </label>
        {#if g.calculo !== 'contar'}
          <label>Del campo
            <select class="campo" value={g.campo ?? ''} onchange={(e) => cambiarGrafico({ campo: texto(e) || null })}>
              <option value="">Elegir…</option>
              {#each tablaPropia.columnas.filter((k) => ['entero', 'decimal'].includes(k.tipo)) as k (k.nombre)}<option>{k.nombre}</option>{/each}
            </select>
          </label>
        {/if}
        {@render marca('Ordenar de mayor a menor', g.porValor, (v) => cambiarGrafico({ porValor: v }))}
        <div class="par">
          <label>Máximo de grupos<input class="campo" type="number" min="1" max="1000" value={g.limite} onchange={(e) => cambiarGrafico({ limite: Math.min(1000, Math.max(1, Math.round(Number(texto(e))) || 12)) })} /></label>
          <label>Releer cada (s)<input class="campo" type="number" min="0" value={g.cadaSegundos} title="0: solo cuando cambian los datos en la aplicación" onchange={(e) => cambiarGrafico({ cadaSegundos: Math.max(0, Math.round(Number(texto(e))) || 0) })} /></label>
        </div>
      {/if}
    {/if}

    {#if c.clic}
      <h4>Al pulsar</h4>
      <ol>
        {#each c.clic as a, i (i)}
          <li>
            <div class="accion">
              <select class="campo" aria-label="Acción {i + 1}" value={a.tipo} onchange={(e) => ide.cambiar(() => (c!.clic![i] = nuevaAccion(texto(e))))}>
                {#each Object.entries(ACCIONES) as [k, v] (k)}<option value={k}>{v}</option>{/each}
              </select>
              <button class="cerrar" aria-label="Quitar acción {i + 1}" onclick={() => ide.cambiar(() => c!.clic!.splice(i, 1))}>×</button>
            </div>
            {#if a.tipo === 'abrir'}
              {@render formularios(a.formulario, (v) => ide.cambiar(() => (a.formulario = v)), null)}
            {:else if a.tipo === 'mensaje'}
              <input class="campo" aria-label="Mensaje" value={a.texto} oninput={(e) => ide.cambiar(() => (a.texto = texto(e)), `${c!.id}.m${i}`)} />
            {/if}
          </li>
        {/each}
      </ol>
      <button class="btn" onclick={() => ide.cambiar(() => c!.clic!.push(nuevaAccion(f.tabla ? 'guardar' : 'mensaje')))}>Añadir acción</button>
      <p class="ayuda">Se hacen en orden. Si una no se completa, las siguientes no se ejecutan.</p>
    {/if}

    <h4>Posición</h4>
    <div class="cuatro">
      {#each [['x', 'X'], ['y', 'Y'], ['ancho', 'Ancho'], ['alto', 'Alto']] as const as [k, t] (k)}
        <label>{t}<input class="campo" type="number" value={c[k]} onchange={(e) => numero(k, e)} /></label>
      {/each}
    </div>
    <div class="grupo">
      <span>Fijar a los bordes</span>
      <div class="lados">
        {#each LADOS as [k, t] (k)}{@render marca(t, c.anclas[k], (v) => poner('anclas', { ...c!.anclas, [k]: v }))}{/each}
      </div>
    </div>
    <div class="accion">
      <span>Orden de tabulación: {indice + 1} de {f.controles.length}</span>
      <button class="btn" disabled={indice === 0} onclick={() => ide.reordenar(c!.id, -1)} aria-label="Antes">↑</button>
      <button class="btn" disabled={indice === f.controles.length - 1} onclick={() => ide.reordenar(c!.id, 1)} aria-label="Después">↓</button>
    </div>
    <div class="lados">
      {@render marca('Visible', c.visible, (v) => poner('visible', v))}
      {#if CATALOGO[c.tipo].dato || c.tipo === 'boton'}{@render marca('Activo', c.activo, (v) => poner('activo', v))}{/if}
    </div>
  {:else}
    <h3>Formulario</h3>
    <label>Nombre<input class="campo" value={f.nombre} onchange={(e) => {
      const n = texto(e).trim()
      if (n && !p.formularios.some((o) => o !== f && o.nombre.toLowerCase() === n.toLowerCase())) ide.cambiar(() => (f.nombre = n))
      e.currentTarget.value = f.nombre
    }} /></label>
    <label>Título<input class="campo" value={f.titulo} oninput={(e) => ide.cambiar(() => (f.titulo = texto(e)), `${f.id}.titulo`)} /></label>
    <label>Tabla que edita{@render tablasDe(f.tabla, (v) => ide.cambiar(() => (f.tabla = v || null)))}</label>
    <div class="cuatro">
      <label>Ancho<input class="campo" type="number" min="160" value={f.ancho} onchange={(e) => ide.cambiar(() => (f.ancho = Math.max(160, Math.round(Number(texto(e))) || 160)))} /></label>
      <label>Alto<input class="campo" type="number" min="120" value={f.alto} onchange={(e) => ide.cambiar(() => (f.alto = Math.max(120, Math.round(Number(texto(e))) || 120)))} /></label>
    </div>
    {@render marca('Aparece en el menú', f.enMenu, (v) => ide.cambiar(() => (f.enMenu = v)))}
    {@render marca('Es el formulario de inicio', p.inicio === f.id, (v) => ide.cambiar(() => (p.inicio = v ? f.id : null)))}
  {/if}
</div>

<style>
  .propiedades { display: grid; gap: 10px; padding: 12px 14px 24px; font-size: 13px; }
  h3 { font-size: 14px; }
  h4 { margin: 8px 0 0; padding-top: 12px; border-top: 1px solid var(--linea); font-size: 13px; }
  label { display: grid; gap: 3px; color: var(--tenue); }
  label :global(.campo) { color: var(--texto); }
  .propiedades :global(.campo) { min-height: 28px; padding: 3px 7px; }
  .propiedades :global(.btn) { min-height: 28px; padding: 0 10px; }
  .marca { display: flex; align-items: center; gap: 7px; color: var(--texto); }
  .cuatro { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: end; }
  .fila { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .lados { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .grupo, .columnas { display: grid; gap: 6px; }
  .grupo > span, .columnas > span { color: var(--tenue); }
  .columnas > div { display: flex; align-items: center; gap: 7px; min-height: 28px; }
  .accion { display: flex; align-items: center; gap: 6px; }
  .accion > :first-child { flex: 1; min-width: 0; }
  ol { display: grid; gap: 8px; margin: 0; padding-left: 18px; }
  li { display: list-item; }
  li > :global(* + *) { margin-top: 4px; }
  .ayuda { color: var(--tenue); }
  textarea { resize: vertical; }
</style>
