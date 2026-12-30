<script lang="ts">
  import { datos, mensajeError, mostrar } from './api'
  import { estilo as estiloDe } from './formato'
  import { echarts, nombrePeriodo, opciones, type Punto } from './graficos'
  import type { Control, Tabla } from './modelo'

  interface Props {
    control: Control
    tablas: Tabla[]
    refresco: number
  }
  let { control, tablas, refresco }: Props = $props()

  let caja: HTMLElement
  let grafico: echarts.ECharts | undefined
  let puntos = $state.raw<Punto[]>([])
  let error = $state('')
  let leido = $state(false)
  let pulso = $state(0)
  let turno = 0

  const tabla = $derived(tablas.find((t) => t.nombre === control.tabla))
  // Como texto, para releer solo si cambia algo de la consulta y no al mover el control.
  const consulta = $derived(JSON.stringify({ ...control.grafico, forma: undefined, cadaSegundos: undefined }))
  const listo = $derived(!!tabla && !!control.grafico?.grupo && (control.grafico.calculo === 'contar' || !!control.grafico.campo))

  async function leer(nombre: string, g: NonNullable<Control['grafico']>) {
    const mio = ++turno
    try {
      const filas = await datos.resumir(nombre, g)
      const tipo = tabla?.columnas.find((c) => c.nombre === g.grupo)?.tipo
      const r = g.relacion
      const nuevos = await Promise.all(
        filas.map(async (f) => {
          let texto = g.periodo ? nombrePeriodo(String(f.etiqueta)) : mostrar(f.etiqueta, tipo)
          if (r) {
            const otra = await datos.obtener(r.tabla, f.etiqueta)
            if (otra) texto = String(otra[r.mostrar] ?? texto)
          }
          return { nombre: texto || '(vacío)', valor: Number(f.valor ?? 0) }
        }),
      )
      if (mio !== turno) return
      puntos = nuevos
      error = ''
      leido = true
    } catch (e) {
      if (mio === turno) error = mensajeError(e)
    }
  }

  $effect(() => {
    void refresco
    void pulso
    const g = JSON.parse(consulta)
    if (listo) leer(tabla!.nombre, g)
  })

  $effect(() => {
    const s = control.grafico?.cadaSegundos ?? 0
    if (s <= 0) return
    const reloj = setInterval(() => pulso++, Math.max(2, s) * 1000)
    return () => clearInterval(reloj)
  })

  $effect(() => {
    grafico = echarts.init(caja, null, { renderer: 'svg' })
    const o = new ResizeObserver(() => grafico?.resize())
    o.observe(caja)
    // El tema se aplica como atributo en la raíz: hay que redibujar si cambia.
    const m = new MutationObserver(() => dibujar())
    m.observe(caja.closest('[data-modo]') ?? document.documentElement, { attributes: true, attributeFilter: ['data-modo', 'style'] })
    return () => {
      o.disconnect()
      m.disconnect()
      grafico?.dispose()
      grafico = undefined
    }
  })

  function dibujar() {
    if (!grafico) return
    const estilo = getComputedStyle(caja)
    const color = (n: string) => estilo.getPropertyValue(n).trim()
    const colores = {
      acento: color('--acento'), tenue: color('--tenue'), linea: color('--linea'), superficie: color('--superficie'), texto: color('--texto'),
      oscuro: caja.closest<HTMLElement>('[data-modo]')?.dataset.modo === 'oscuro',
    }
    grafico.setOption(opciones(control.grafico?.forma ?? 'barras', puntos, colores, !matchMedia('(prefers-reduced-motion: reduce)').matches), { notMerge: true })
  }

  $effect(() => {
    void puntos
    void control.grafico?.forma
    dibujar()
  })
</script>

<figure style={estiloDe(control.aspecto, control.cursor)}>
  {#if control.texto}<figcaption>{control.texto}</figcaption>{/if}
  <div class="zona">
    <div class="lienzo" bind:this={caja} style:visibility={listo && !error && puntos.length ? 'visible' : 'hidden'}></div>
    {#if error}<p class="error">{error}</p>
    {:else if !listo}<p>Elige la tabla y los campos en las propiedades.</p>
    {:else if leido && !puntos.length}<p>Todavía no hay datos.</p>{/if}
  </div>
</figure>

<style>
  figure { display: flex; flex-direction: column; height: 100%; margin: 0; padding: 12px; border: 1px solid var(--linea); border-radius: 7px; background: var(--superficie); }
  figcaption { flex: none; padding: 0 4px 8px; font-weight: 700; }
  .zona { position: relative; flex: 1; min-height: 0; }
  .lienzo { position: absolute; inset: 0; }
  p { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; color: var(--tenue); }
  p.error { color: var(--error); }
</style>
