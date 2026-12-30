<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { CATALOGO, type Accion } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  /** `alCambiar` recibe la lista entera ya cambiada. */
  let { acciones, alCambiar }: { acciones: Accion[]; alCambiar: (a: Accion[]) => void } = $props()

  const ACCIONES: [string, [Accion['tipo'], string][]][] = [
    ['Registro', [['guardar', 'Guardar el registro'], ['nuevo', 'Empezar un registro nuevo'], ['eliminar', 'Eliminar el registro'], ['primero', 'Ir al primer registro'], ['anterior', 'Ir al anterior'], ['siguiente', 'Ir al siguiente'], ['ultimo', 'Ir al último registro'], ['refrescar', 'Actualizar los datos']]],
    ['Ventanas', [['abrir', 'Abrir un formulario'], ['cerrar', 'Cerrar este formulario'], ['salir', 'Salir de la aplicación'], ['mensaje', 'Mostrar un mensaje']]],
    ['Controles', [['poner', 'Poner un valor en'], ['sumar', 'Sumar a'], ['mostrar', 'Mostrar'], ['ocultar', 'Ocultar'], ['activar', 'Activar'], ['desactivar', 'Desactivar']]],
  ]
  const p = $derived(ide.proyecto!)
  const f = $derived(ide.formulario!)

  function controles(tipo: Accion['tipo']) {
    return f.controles.filter((c) => {
      const ficha = CATALOGO[c.tipo]
      if (tipo === 'poner') return ficha.dato || c.texto !== undefined || c.tipo === 'pestanas'
      if (tipo === 'sumar') return ['numero', 'progreso', 'deslizador', 'texto', 'etiqueta'].includes(c.tipo)
      if (tipo === 'mostrar' || tipo === 'ocultar') return !['temporizador', 'menu_contextual'].includes(c.tipo)
      return ficha.dato || ['boton', 'enlace', 'temporizador', 'navegador', 'menu', 'menu_contextual', 'barra_herramientas', 'pestanas'].includes(c.tipo)
    })
  }
  function nueva(tipo: Accion['tipo']): Accion {
    const control = controles(tipo)[0]?.id ?? ''
    if (tipo === 'abrir') return { tipo, formulario: p.formularios.find((o) => o !== f)?.id ?? f.id }
    if (tipo === 'mensaje') return { tipo, texto: 'Listo' }
    if (tipo === 'poner') return { tipo, control, valor: '' }
    if (tipo === 'sumar') return { tipo, control, valor: '1' }
    if (tipo === 'mostrar' || tipo === 'ocultar' || tipo === 'activar' || tipo === 'desactivar') return { tipo, control }
    return { tipo } as Accion
  }
  const copia = () => $state.snapshot(acciones) as Accion[]
  function en(i: number, v: Partial<Accion>) {
    const l = copia()
    l[i] = { ...l[i], ...v } as Accion
    alCambiar(l)
  }
  function mover(i: number, d: number) {
    const l = copia()
    const [a] = l.splice(i, 1)
    l.splice(i + d, 0, a)
    alCambiar(l)
  }
</script>

<div class="acciones">
  {#each acciones as a, i (i)}
    <div class="accion">
      <div class="cabeza">
        <span>{i + 1}</span>
        <select class="campo" aria-label="Acción {i + 1}" value={a.tipo} onchange={(e) => { const l = copia(); l[i] = nueva(e.currentTarget.value as Accion['tipo']); alCambiar(l) }}>
          {#each ACCIONES as [g, lista] (g)}
            <optgroup label={g}>{#each lista as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>
          {/each}
        </select>
        <button type="button" title="Subir" aria-label="Subir acción {i + 1}" disabled={i === 0} onclick={() => mover(i, -1)}><Icono nombre="arriba" medida={14} /></button>
        <button type="button" title="Bajar" aria-label="Bajar acción {i + 1}" disabled={i === acciones.length - 1} onclick={() => mover(i, 1)}><Icono nombre="abajo" medida={14} /></button>
        <button type="button" title="Quitar" aria-label="Quitar acción {i + 1}" onclick={() => alCambiar(copia().filter((_, k) => k !== i))}><Icono nombre="eliminar" medida={14} /></button>
      </div>
      {#if a.tipo === 'abrir'}
        <select class="campo" aria-label="Formulario" value={a.formulario} onchange={(e) => en(i, { formulario: e.currentTarget.value })}>
          {#each p.formularios as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
        </select>
      {:else if a.tipo === 'mensaje'}
        <input class="campo" aria-label="Mensaje" value={a.texto} oninput={(e) => en(i, { texto: e.currentTarget.value })} />
      {:else if 'control' in a}
        <select class="campo" aria-label="Control" value={a.control} onchange={(e) => en(i, { control: e.currentTarget.value })}>
          {#each controles(a.tipo) as c (c.id)}<option value={c.id}>{c.nombre}</option>{:else}<option value="">No hay ningún control que sirva</option>{/each}
        </select>
        {#if 'valor' in a}
          <input class="campo" aria-label="Valor" value={a.valor} placeholder="Valor, {'{hora}'} o {'{txtNombre}'}" oninput={(e) => en(i, { valor: e.currentTarget.value })} />
        {/if}
      {/if}
    </div>
  {/each}
  <button type="button" class="btn" onclick={() => alCambiar([...copia(), nueva(f.tabla ? 'guardar' : 'mensaje')])}><Icono nombre="mas" />Añadir acción</button>
  {#if acciones.length}<p>Se hacen en orden. Si una no se completa, las siguientes no se ejecutan. En los textos, {'{hora}'}, {'{fecha}'} o {'{nombreDelControl}'} se cambian por su valor.</p>{/if}
</div>

<style>
  .acciones { display: grid; gap: 8px; padding: 8px; }
  .accion { display: grid; gap: 4px; }
  .cabeza { display: flex; align-items: center; gap: 2px; }
  .cabeza span { flex: none; width: 16px; color: var(--tenue); font-size: 12px; }
  .cabeza select { flex: 1; min-width: 0; }
  .cabeza button { display: grid; place-items: center; width: 22px; height: 26px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .cabeza button:hover:not(:disabled) { background: var(--resalte); }
  .cabeza button:disabled { opacity: 0.35; }
  .acciones :global(.campo) { min-height: 26px; padding: 2px 6px; font-size: 13px; }
  .accion > :global(.campo) { margin-left: 18px; width: calc(100% - 18px); }
  .btn { min-height: 28px; font-size: 13px; }
  p { color: var(--tenue); font-size: 12px; }
</style>
