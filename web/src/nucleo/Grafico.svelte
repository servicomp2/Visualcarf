<script lang="ts">
  import { BarChart, LineChart, PieChart } from 'echarts/charts'
  import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
  import * as echarts from 'echarts/core'
  import { SVGRenderer } from 'echarts/renderers'
  import { datos, mensajeError, mostrar } from './api'
  import { estilo as estiloDe } from './formato'
  import type { Control, Tabla } from './modelo'

  echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, AriaComponent, SVGRenderer])

  interface Props {
    control: Control
    tablas: Tabla[]
    refresco: number
  }
  let { control, tablas, refresco }: Props = $props()

  let caja: HTMLElement
  let grafico: echarts.ECharts | undefined
  let puntos = $state.raw<{ nombre: string; valor: number }[]>([])
  let error = $state('')
  let leido = $state(false)
  let pulso = $state(0)
  let turno = 0

  const tabla = $derived(tablas.find((t) => t.nombre === control.tabla))
  // Como texto, para releer solo si cambia algo de la consulta y no al mover el control.
  const consulta = $derived(JSON.stringify({ ...control.grafico, forma: undefined, cadaSegundos: undefined }))
  const listo = $derived(!!tabla && !!control.grafico?.grupo && (control.grafico.calculo === 'contar' || !!control.grafico.campo))

  function periodo(v: string): string {
    const [a, m, d] = v.split('-').map(Number)
    if (!m) return v
    const opciones: Intl.DateTimeFormatOptions = d ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' }
    return new Intl.DateTimeFormat(undefined, opciones).format(new Date(a, m - 1, d || 1))
  }

  async function leer(nombre: string, g: NonNullable<Control['grafico']>) {
    const mio = ++turno
    try {
      const filas = await datos.resumir(nombre, g)
      const tipo = tabla?.columnas.find((c) => c.nombre === g.grupo)?.tipo
      const r = g.relacion
      const nuevos = await Promise.all(
        filas.map(async (f) => {
          let texto = g.periodo ? periodo(String(f.etiqueta)) : mostrar(f.etiqueta, tipo)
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
    const oscuro = caja.closest<HTMLElement>('[data-modo]')?.dataset.modo === 'oscuro'
    const forma = control.grafico?.forma ?? 'barras'
    const redondo = forma === 'circular' || forma === 'anillo'
    const numero = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
    const corto = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
    const texto = { color: color('--tenue'), fontFamily: 'IBM Plex Sans', fontSize: 12 }
    const categorias = { type: 'category' as const, data: puntos.map((p) => p.nombre), axisLabel: { ...texto, hideOverlap: true }, axisTick: { show: false }, axisLine: { lineStyle: { color: color('--linea') } } }
    const valores = { type: 'value' as const, axisLabel: { ...texto, formatter: (v: number) => corto.format(v) }, splitLine: { lineStyle: { color: color('--linea') } } }
    const horizontal = forma === 'horizontales'
    grafico.setOption(
      {
        aria: { enabled: true },
        animationDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350,
        textStyle: texto,
        color: oscuro
          ? ['#61d9d2', '#ffbe45', '#8fb8ff', '#ff9098', '#74da9d', '#d3a6f0', '#c9d36a', '#afc5c8']
          : ['#005961', '#d98a00', '#3f6fc4', '#b02736', '#2f8f5b', '#84509f', '#7c8420', '#77898b'],
        tooltip: {
          trigger: redondo ? 'item' : 'axis',
          confine: true,
          backgroundColor: color('--superficie'),
          borderColor: color('--linea'),
          textStyle: { ...texto, color: color('--texto') },
          valueFormatter: (v: unknown) => numero.format(Number(v)),
        },
        ...(redondo
          ? { legend: { type: 'scroll', bottom: 0, textStyle: texto } }
          : {
              grid: { left: 8, right: 16, top: 12, bottom: 4, containLabel: true },
              xAxis: horizontal ? valores : categorias,
              yAxis: horizontal ? { ...categorias, inverse: true } : valores,
            }),
        series: [
          redondo
            ? {
                type: 'pie', radius: forma === 'anillo' ? ['42%', '70%'] : '70%', center: ['50%', '45%'], label: { show: false },
                itemStyle: { borderColor: color('--superficie'), borderWidth: 2 },
                data: puntos.map((p) => ({ name: p.nombre, value: p.valor })),
              }
            : {
                type: forma === 'lineas' || forma === 'area' ? 'line' : 'bar',
                data: puntos.map((p) => p.valor), barMaxWidth: 44, symbolSize: 7,
                itemStyle: { color: color('--acento'), borderRadius: horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0] },
                ...(forma === 'area' && { areaStyle: { color: color('--acento'), opacity: 0.18 } }),
              },
        ],
      } as echarts.EChartsCoreOption,
      { notMerge: true },
    )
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
