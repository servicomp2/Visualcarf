// Dibujo de los gráficos con Apache ECharts. Lo usan los formularios y los informes.
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import { mostrar } from './api'
import type { Fila, FormaGrafico, Valor } from './modelo'
import { calcular, comparar, type Elemento, type Fuente } from './reporte'

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, AriaComponent, SVGRenderer, CanvasRenderer])
export { echarts }

export interface Punto {
  nombre: string
  valor: number
}
export interface Colores {
  acento: string
  tenue: string
  linea: string
  superficie: string
  texto: string
  oscuro: boolean
}

export function nombrePeriodo(v: string): string {
  const [a, m, d] = v.split('-').map(Number)
  if (!m) return v
  const opciones: Intl.DateTimeFormatOptions = d ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' }
  return new Intl.DateTimeFormat(undefined, opciones).format(new Date(a, m - 1, d || 1))
}

export function opciones(forma: FormaGrafico, puntos: Punto[], c: Colores, animar: boolean): echarts.EChartsCoreOption {
  const redondo = forma === 'circular' || forma === 'anillo'
  const numero = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
  const corto = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
  const texto = { color: c.tenue, fontFamily: 'IBM Plex Sans', fontSize: 12 }
  const categorias = { type: 'category' as const, data: puntos.map((p) => p.nombre), axisLabel: { ...texto, hideOverlap: true }, axisTick: { show: false }, axisLine: { lineStyle: { color: c.linea } } }
  const valores = { type: 'value' as const, axisLabel: { ...texto, formatter: (v: number) => corto.format(v) }, splitLine: { lineStyle: { color: c.linea } } }
  const horizontal = forma === 'horizontales'
  return {
    aria: { enabled: true },
    animation: animar,
    animationDuration: 350,
    textStyle: texto,
    color: c.oscuro
      ? ['#61d9d2', '#ffbe45', '#8fb8ff', '#ff9098', '#74da9d', '#d3a6f0', '#c9d36a', '#afc5c8']
      : ['#005961', '#d98a00', '#3f6fc4', '#b02736', '#2f8f5b', '#84509f', '#7c8420', '#77898b'],
    tooltip: {
      trigger: redondo ? 'item' : 'axis',
      confine: true,
      backgroundColor: c.superficie,
      borderColor: c.linea,
      textStyle: { ...texto, color: c.texto },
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
            itemStyle: { borderColor: c.superficie, borderWidth: 2 },
            data: puntos.map((p) => ({ name: p.nombre, value: p.valor })),
          }
        : {
            type: forma === 'lineas' || forma === 'area' ? 'line' : 'bar',
            data: puntos.map((p) => p.valor), barMaxWidth: 44, symbolSize: 7,
            itemStyle: { color: c.acento, borderRadius: horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0] },
            ...(forma === 'area' && { areaStyle: { color: c.acento, opacity: 0.18 } }),
          },
    ],
  }
}

/** Agrupa los registros de una sección del informe, igual que la base de datos lo hace en los formularios. */
export function puntosDe(e: Elemento, filas: Fila[], f: Fuente): Punto[] {
  const g = e.grafico!
  const largo = g.periodo && { dia: 10, mes: 7, anio: 4 }[g.periodo]
  const grupos = new Map<string, { clave: Valor; valores: Valor[] }>()
  for (const q of filas) {
    const clave = largo ? String(q[g.grupo] ?? '').slice(0, largo) : (q[g.grupo] ?? null)
    const k = String(clave ?? '')
    if (!grupos.has(k)) grupos.set(k, { clave, valores: [] })
    grupos.get(k)!.valores.push(g.calculo === 'contar' ? true : g.campo ? (q[g.campo] ?? null) : null)
  }
  const tipo = f.tabla?.columnas.find((c) => c.nombre === g.grupo)?.tipo
  const puntos = [...grupos.values()].sort((a, b) => comparar(a.clave, b.clave)).map(({ clave, valores }) => {
    const otra = g.relacion && f.relacionados[g.relacion.tabla]?.get(String(clave))?.[g.relacion.mostrar]
    const nombre = otra !== undefined && otra !== null ? String(otra) : g.periodo ? nombrePeriodo(String(clave)) : mostrar(clave, tipo)
    return { nombre: nombre || '(vacío)', valor: Number(calcular(g.calculo, valores) ?? 0) }
  })
  if (g.porValor) puntos.sort((a, b) => b.valor - a.valor)
  return puntos.slice(0, g.limite || 50)
}

/** Gráfico para papel: fondo blanco y nitidez de impresión. */
export function graficoPng(e: Elemento, filas: Fila[], f: Fuente, acento: string): string | null {
  const puntos = e.grafico?.grupo ? puntosDe(e, filas, f) : []
  if (!puntos.length) return null
  const caja = document.createElement('div')
  const g = echarts.init(caja, null, { renderer: 'canvas', width: e.ancho, height: e.alto, devicePixelRatio: 3 })
  try {
    g.setOption(opciones(e.grafico!.forma, puntos, { acento, tenue: '#486166', linea: '#d5dfe0', superficie: '#ffffff', texto: '#162e33', oscuro: false }, false))
    return g.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#ffffff' })
  } finally {
    g.dispose()
  }
}
