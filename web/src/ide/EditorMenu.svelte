<script lang="ts">
  import { untrack } from 'svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { CATALOGO, nuevoId, type Control, type ElementoMenu } from '../nucleo/modelo'
  import Acciones from './Acciones.svelte'
  import { ide } from './estado.svelte'
  import SelectorIcono from './SelectorIcono.svelte'

  let { control, alCerrar }: { control: Control; alCerrar: () => void } = $props()
  // Se trabaja sobre una copia: Cancelar no deja rastro y Aceptar es un solo paso de Deshacer.
  let lista = $state<ElementoMenu[]>(untrack(() => $state.snapshot(control.elementos ?? []) as ElementoMenu[]))
  let elegido = $state<string>('')
  const plano = $derived(control.tipo === 'barra_herramientas')

  const filas = $derived.by(() => {
    const r: { e: ElementoMenu; nivel: number; hermanos: ElementoMenu[]; padre: ElementoMenu | null }[] = []
    const ir = (l: ElementoMenu[], nivel: number, padre: ElementoMenu | null) => {
      for (const e of l) {
        r.push({ e, nivel, hermanos: l, padre })
        ir(e.hijos, nivel + 1, e)
      }
    }
    ir(lista, 0, null)
    return r
  })
  const actual = $derived(filas.find((f) => f.e.id === elegido))
  const e = $derived(actual?.e)
  const nuevo = (texto: string): ElementoMenu => ({ id: nuevoId(), texto, activo: true, acciones: [], hijos: [] })

  function anadir(donde: 'despues' | 'dentro', texto = 'Elemento') {
    const n = nuevo(texto)
    if (donde === 'dentro' && actual) actual.e.hijos.push(n)
    else if (actual) actual.hermanos.splice(actual.hermanos.indexOf(actual.e) + 1, 0, n)
    else lista.push(n)
    elegido = n.id
  }
  function mover(d: number) {
    const { hermanos: h, e } = actual!
    const i = h.indexOf(e)
    const [x] = h.splice(i, 1)
    h.splice(i + d, 0, x)
  }
  function entrar() {
    const { hermanos: h, e } = actual!
    const i = h.indexOf(e)
    const [x] = h.splice(i, 1)
    h[i - 1].hijos.push(x)
  }
  function salir() {
    const { hermanos: h, padre } = actual!
    const arriba = filas.find((f) => f.e === padre)!
    const [x] = h.splice(h.indexOf(actual!.e), 1)
    arriba.hermanos.splice(arriba.hermanos.indexOf(padre!) + 1, 0, x)
  }
  function quitar() {
    const { hermanos: h, padre } = actual!
    const i = h.indexOf(actual!.e)
    h.splice(i, 1)
    elegido = (h[i] ?? h[i - 1] ?? padre)?.id ?? ''
  }
  function plantilla() {
    const con = (texto: string, icono: string | undefined, atajo: string | undefined, acciones: ElementoMenu['acciones'] = []): ElementoMenu => ({ ...nuevo(texto), icono, atajo, acciones })
    const datos = !!ide.formulario?.tabla
    const registro = datos
      ? [con('Nuevo', 'nuevo', 'Ctrl+N', [{ tipo: 'nuevo' }]), con('Guardar', 'guardar', 'Ctrl+G', [{ tipo: 'guardar' }]), con('Eliminar', 'papelera', undefined, [{ tipo: 'eliminar' }])]
      : []
    const refrescar = con('Actualizar', 'actualizar', 'F5', [{ tipo: 'refrescar' }])
    if (control.tipo !== 'menu') lista = [...registro, ...(datos ? [nuevo('-')] : []), refrescar]
    else
      lista = [
        { ...nuevo('Archivo'), hijos: [...registro, ...(datos ? [nuevo('-')] : []), con('Salir', 'salir', 'Ctrl+Q', [{ tipo: 'salir' }])] },
        { ...nuevo('Ver'), hijos: [refrescar] },
        { ...nuevo('Ayuda'), hijos: [con('Acerca de', 'informacion', undefined, [{ tipo: 'mensaje', texto: `${ide.proyecto!.nombre} ${ide.proyecto!.version}` }])] },
      ]
    elegido = lista[0].id
  }

  let errorAtajo = $state('')
  function ponerAtajo(v: string) {
    const s = v.trim()
    const ok = !s || /^((ctrl|alt|mayús|mayus|shift)\s*\+\s*)*(f([1-9]|1[0-2])|[a-z0-9ñ]|supr|intro|esc|insert|home|end)$/i.test(s)
    const solo = /^[a-z0-9ñ]$/i.test(s)
    errorAtajo = ok && !solo ? '' : 'Escríbelo así: Ctrl+N, Alt+F4 o F5.'
    if (!errorAtajo) e!.atajo = s || undefined
  }
  $effect(() => {
    void elegido
    errorAtajo = ''
  })

  function aceptar() {
    const nuevos = $state.snapshot(lista) as ElementoMenu[]
    ide.cambiar(() => (control.elementos = nuevos))
    alCerrar()
  }
</script>

<Dialogo titulo="{CATALOGO[control.tipo].nombre}: {control.nombre}" ancho="820px" {alCerrar}>
  <div class="editor">
    <div class="izq">
      <div class="botones">
        <button title="Añadir elemento" onclick={() => anadir('despues')}><Icono nombre="mas" /></button>
        {#if !plano}<button title="Añadir dentro" disabled={!e || e.texto === '-'} onclick={() => anadir('dentro')}><Icono nombre="menu" /></button>{/if}
        <button title="Añadir separador" disabled={!e} onclick={() => anadir('despues', '-')}><Icono nombre="separador" /></button>
        <i></i>
        <button title="Subir" disabled={!actual || actual.hermanos.indexOf(actual.e) === 0} onclick={() => mover(-1)}><Icono nombre="arriba" /></button>
        <button title="Bajar" disabled={!actual || actual.hermanos.indexOf(actual.e) === actual.hermanos.length - 1} onclick={() => mover(1)}><Icono nombre="abajo" /></button>
        {#if !plano}
          <button title="Sacar un nivel" disabled={!actual?.padre} onclick={salir}><Icono nombre="izquierda" /></button>
          <button title="Meter en el anterior" disabled={!actual || actual.hermanos.indexOf(actual.e) === 0 || actual.hermanos[actual.hermanos.indexOf(actual.e) - 1].texto === '-'} onclick={entrar}><Icono nombre="derecha" /></button>
        {/if}
        <i></i>
        <button title="Quitar" disabled={!e} onclick={quitar}><Icono nombre="eliminar" /></button>
      </div>
      <div class="arbol" role="listbox" aria-label="Elementos">
        {#each filas as { e: x, nivel } (x.id)}
          <button role="option" aria-selected={x.id === elegido} style:padding-left="{10 + nivel * 20}px" onclick={() => (elegido = x.id)}>
            {#if x.texto === '-'}<span class="raya">Separador</span>
            {:else}<span class="hueco">{#if x.icono}<Icono nombre={x.icono} />{/if}</span><span class="texto">{x.texto || '(sin texto)'}</span><small>{x.atajo}</small>{/if}
          </button>
        {:else}
          <div class="nada"><p>Todavía no hay elementos.</p><button class="btn" onclick={plantilla}>Empezar con los habituales</button></div>
        {/each}
      </div>
    </div>
    <div class="der">
      {#if e && e.texto !== '-'}
        <label>Texto<input class="campo" id="menu-texto" value={e.texto} oninput={(ev) => (e.texto = ev.currentTarget.value === '-' ? '' : ev.currentTarget.value)} /></label>
        <div class="par">
          <div class="rotulo">Icono<SelectorIcono valor={e.icono} alCambiar={(v) => (e.icono = v)} /></div>
          <label>Atajo<input class="campo" value={e.atajo ?? ''} placeholder="Ctrl+N" aria-invalid={!!errorAtajo} onchange={(ev) => ponerAtajo(ev.currentTarget.value)} /></label>
        </div>
        {#if errorAtajo}<p class="error">{errorAtajo}</p>{/if}
        <label class="marca"><input type="checkbox" bind:checked={e.activo} />Activo</label>
        {#if e.hijos.length}
          <p>Al pulsarlo se abren sus elementos.</p>
        {:else}
          <h3>Al pulsar</h3>
          <Acciones acciones={e.acciones} titulo="{e.texto}: al pulsar" lugar={{ formulario: ide.formulario!.id, control: control.id, elemento: e.id, evento: 'clic' }} alCambiar={(a) => (e.acciones = a)} />
        {/if}
      {:else if !e}
        <p>Elige un elemento de la lista para cambiarlo.</p>
      {/if}
    </div>
    <footer><button class="btn" onclick={alCerrar}>Cancelar</button><button class="btn principal" onclick={aceptar}>Aceptar</button></footer>
  </div>
</Dialogo>

<style>
  .editor { display: grid; grid-template: 400px auto / 320px minmax(0, 1fr); }
  .izq { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--linea); }
  .botones { display: flex; flex: none; gap: 1px; padding: 6px; border-bottom: 1px solid var(--linea); }
  .botones button { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .botones button:hover:not(:disabled) { background: var(--resalte); }
  .botones button:disabled { opacity: 0.35; cursor: default; }
  .botones i { width: 1px; margin: 4px; background: var(--linea); }
  .arbol { flex: 1; overflow: auto; padding: 4px; }
  .arbol > button { display: flex; align-items: center; gap: 7px; width: 100%; height: 28px; padding: 0 10px; border: 0; border-radius: 3px; background: none; font-size: 13px; text-align: left; }
  .arbol > button[aria-selected='true'] { background: var(--resalte); color: var(--acento); }
  .hueco { width: 16px; height: 16px; }
  .texto { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: var(--tenue); }
  .raya { flex: 1; border-top: 1px solid var(--borde); color: transparent; font-size: 0; }
  .nada { display: grid; justify-items: center; gap: 12px; padding: 60px 12px; }
  .der { display: grid; align-content: start; gap: 12px; padding: 16px; overflow: auto; }
  label, .rotulo { display: grid; gap: 4px; font-weight: 500; }
  label .campo { font-weight: 400; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .marca { display: flex; align-items: center; gap: 7px; font-weight: 400; }
  h3 { font-size: 14px; }
  p { color: var(--tenue); font-size: 13px; }
  p.error { color: var(--error); }
  footer { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--linea); }
</style>
