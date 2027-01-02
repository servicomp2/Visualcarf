import { describe, expect, it } from 'vitest'
import { Detenido, FalloCodigo, Maquina, type Anfitrion } from './maquina'
import { traducir, type Contexto, type Unidad } from './traducir'
import { Fecha, texto, type Dato } from './valores'

const contexto: Contexto = {
  objetos: (u): ReturnType<Contexto['objetos']> => (u.clase === 'formulario' ? { me: { nombre: 'Me' }, txtNombre: { nombre: 'txtNombre', miembros: ['Text', 'SetFocus'] }, lstDatos: { nombre: 'lstDatos', miembros: ['AddItem', 'ListCount'] } } : {}),
  funciones: { msgbox: { nombre: 'MsgBox', min: 1, max: 3 } },
}
function preparar(unidades: Unidad[]) {
  const { programa, errores } = traducir(unidades, contexto)
  expect(errores).toEqual([])
  const dichos: string[] = []
  const controles: Record<string, Record<string, Dato>> = { txtNombre: { Text: 'Ana' }, lstDatos: {}, Me: { Caption: '' } }
  const a: Anfitrion = {
    objeto: (n) => controles[n],
    leer: (o, n) => (o as Record<string, Dato>)[n] ?? null,
    poner: (o, n, v) => void ((o as Record<string, Dato>)[n] = v),
    llamar: async (_, n, d) => {
      await Promise.resolve()
      dichos.push(`${n}:${d.map(texto).join('|')}`)
      return null
    },
    recorrer: () => [],
    funcion: async (_, d) => (dichos.push(texto(d[0])), 6),
  }
  // Lo que viaja en la aplicación es texto: tiene que sobrevivir al viaje.
  return { m: new Maquina(JSON.parse(JSON.stringify(programa)), a), dichos, controles }
}
/** Ejecuta el cuerpo de una función y devuelve su resultado. */
async function da(cuerpo: string, resto = ''): Promise<Dato> {
  const { m } = preparar([{ nombre: 'M', clase: 'modulo', codigo: `Public Function F()\n${cuerpo}\nEnd Function\n${resto}` }])
  return m.llamarEn('M', 'F')
}
const errores = (codigo: string, clase: Unidad['clase'] = 'formulario') => traducir([{ nombre: 'U', clase, codigo }], contexto).errores.map((e) => `${e.linea}: ${e.mensaje}`)
const dentro = (cuerpo: string) => errores(`Sub P()\n${cuerpo}\nEnd Sub`)

describe('código: cálculos', () => {
  it('respeta el orden de los signos', async () => {
    expect(await da('F = 2 + 3 * 4 ^ 2 - 10 / 4')).toBe(47.5)
    expect(await da('F = -2 ^ 2')).toBe(-4)
    // Como en VB6: primero *, después \\ y después Mod.
    expect(await da('F = 17 \\ 5 * 10 + 17 Mod 5')).toBe(2)
    expect(await da('F = 0.1 + 0.2')).toBe(0.3)
    expect(await da('F = "Total: " & 2 + 3')).toBe('Total: 5')
    expect(await da('F = Not 1 = 2 And 3 > 2')).toBe(true)
  })
  it('une textos y suma números', async () => {
    expect(await da('F = "a" + "b" & 1')).toBe('ab1')
    expect(await da('F = "2" + 1')).toBe(3)
    expect(await da('F = "dice ""hola"""')).toBe('dice "hola"')
  })
  it('compara como los bloques', async () => {
    expect(await da('F = "ANA" = "ana"')).toBe(true)
    expect(await da('F = "10" > "9"')).toBe(true)
    expect(await da('F = "2026-01-31" < "1/2/2026"')).toBe(true)
    expect(await da('F = "factura-01" Like "factura-##"')).toBe(true)
  })
  it('un dato vacío cuenta como 0 junto a un número', async () => {
    expect(await da('Dim x\nF = (x <= 0) & (x = 0) & (x > 1) & (0 < x) & (x = "") & IsNull(x) & (x + 1)')).toBe(await da('F = True & True & False & False & True & True & 1'))
  })
  it('no calcula la segunda parte si no hace falta', async () => {
    expect(await da('Dim x\nx = 0\nF = x <> 0 And 10 / x > 1')).toBe(false)
    expect(await da('F = IIf(True, 1, 1 / 0)')).toBe(1)
  })
  it('pasa cada dato al tipo de su variable', async () => {
    expect(await da('Dim n As Integer\nn = "7"\nF = n + 1')).toBe(8)
    expect(await da('Dim n As Long\nn = 2.5\nF = n')).toBe(3)
    expect(await da('Dim d As Date\nd = "31/12/2026"\nF = d')).toEqual(new Fecha('2026-12-31'))
    await expect(da('Dim n As Integer\nn = "hola"')).rejects.toThrow('«hola» no es un número.')
  })
})

describe('código: funciones', () => {
  it('de texto', async () => {
    expect(await da('F = Mid("Factura", 2, 3) & Left("abc", 2) & Right("abc", 1) & Len("año")')).toBe('actabc3')
    expect(await da('F = InStr("Hola mundo", "MUNDO") & Replace("a-b", "-", "+") & UCase(Trim(" ñ "))')).toBe('6a+bÑ')
    expect(await da('F = Join(Split("a,b,c", ","), ";") & UBound(Split("a,b,c", ","))')).toBe('a;b;c2')
  })
  it('de fecha', async () => {
    expect(await da('F = DateAdd("m", 1, "31/01/2026")')).toEqual(new Fecha('2026-02-28'))
    expect(await da('F = DateDiff("d", "2026-02-01", "2026-03-01")')).toBe(28)
    expect(await da('F = Format("2026-02-05 18:07:00", "dd/mm/yy hh:nn") & Format("2026-02-05 18:07:00", " h:mm AM/PM")')).toBe('05/02/26 18:07 6:07 PM')
    expect(await da('F = "2026-03-01" - 1')).toEqual(new Fecha('2026-02-28'))
    expect(await da('F = IsDate("31/02/2026")')).toBe(false)
  })
  it('las fechas van entre comillas, en el lado que sea', async () => {
    const f = 'Dim d As Date\nd = "31/12/2026"\n'
    expect(await da(`${f}F = (d = "31/12/2026") & ("31/12/2026" = d) & ("2026-12-31" = d) & (d = "31-12-2026") & ("1/1/2027" > d) & (d < "1/1/2027") & ("30/12/2026" = d)`)).toBe('SíSíSíSíSíSíNo')
    expect(await da('F = ("05/02/2026 18:00" = "05/02/2026") & ("05/02/2026" = "05/02/2026 18:00") & ("05/02/2026 18:00" > "05/02/2026 9:30")')).toBe('SíSíSí')
    expect(await da(`${f}F = (d + 1) & " " & (1 + d) & " " & (d - 30) & " " & (d - "1/12/2026") & " " & ("1/1/2027" - d)`)).toBe('01/01/2027 01/01/2027 01/12/2026 30 1')
    expect(await da(`${f}F = Max(d, "1/1/2027") & " " & Min("1/1/2027", d) & " " & Year("5/2/2026") & " " & (d = "") & ("" <> d)`)).toBe('01/01/2027 31/12/2026 2026 NoSí')
    expect(await da(`${f}Select Case d\nCase "1/1/2026" To "31/12/2026"\nF = "este"\nCase Else\nF = "otro"\nEnd Select`)).toBe('este')
    // Un texto que no es una fecha es distinto, pero no va antes ni después.
    expect(await da(`${f}F = ("hola" = d)`)).toBe(false)
    await expect(da(`${f}F = ("hola" < d)`)).rejects.toThrow('«hola» no es una fecha.')
    expect(dentro('Dim d As Date\nd = "31/02/2026"')).toEqual(['3: «31/02/2026» no es una fecha. Se escribe "31/12/2026" o "2026-12-31".'])
    expect(dentro('Dim d As Date = "mañana"')[0]).toContain('no es una fecha')
    expect(dentro('Dim d As Date\nd = #31/12/2026#')).toEqual(['3: Las fechas van entre comillas dobles: "31/12/2026".'])
  })
  it('Static conserva el valor entre llamadas', async () => {
    const codigo = `Public Function Cuenta()
Static n As Integer, desde As Integer = 10, l(2) As Integer, c As New Collection
n = n + 1
desde = desde + 1
l(1) = l(1) + 2
c.Add n
Cuenta = n & "-" & desde & "-" & l(1) & "-" & c.Count
End Function
Public Function Otra()
Static n As Integer
n = n + 5
Otra = n
End Function
Public Static Function Toda()
Dim n As Integer
n = n + 1
Toda = n
End Function
Public Function Suelta()
Dim n As Integer
n = n + 1
Suelta = n
End Function`
    const { m } = preparar([{ nombre: 'M', clase: 'modulo', codigo }])
    const tres = async (r: string) => [await m.llamarEn('M', r), await m.llamarEn('M', r), await m.llamarEn('M', r)]
    expect(await tres('Cuenta')).toEqual(['1-11-2-1', '2-12-4-2', '3-13-6-3'])
    expect(await tres('Otra')).toEqual([5, 10, 15])
    expect(await tres('Toda')).toEqual([1, 2, 3])
    expect(await tres('Suelta')).toEqual([1, 1, 1])
    // Cada objeto de una clase tiene los suyos.
    const clase: Unidad = { nombre: 'Caja', clase: 'clase', codigo: 'Public Function Mas()\nStatic n As Integer\nn = n + 1\nMas = n\nEnd Function' }
    const otra = preparar([clase, { nombre: 'M', clase: 'modulo', codigo: 'Public Function F()\nDim a As New Caja, b As New Caja\na.Mas\na.Mas\nF = a.Mas() & b.Mas()\nEnd Function' }])
    expect(await otra.m.llamarEn('M', 'F')).toBe('31')
  })
  it('de número', async () => {
    expect(await da('F = Round(2.5) + Round(1.005, 2)')).toBe(4.01)
    expect(await da('F = Int(-1.5) & Fix(-1.5) & Val("12 años")')).toBe('-2-112')
    expect(await da('F = Format(7, "0000") & Format(-3, "0")')).toBe('0007-3')
    expect(await da('F = Format(0.256, "0%")')).toBe('26%')
  })
})

describe('código: órdenes', () => {
  it('condiciones', async () => {
    const f = (n: number) => da(`Dim n\nn = ${n}\nIf n < 0 Then\nF = "menos"\nElseIf n = 0 Then\nF = "cero"\nElse\nF = "más"\nEnd If`)
    expect([await f(-1), await f(0), await f(1)]).toEqual(['menos', 'cero', 'más'])
    expect(await da('If 1 = 2 Then F = "a": F = "b" Else F = "c"')).toBe('c')
    expect(await da('F = "x"\nIf 1 = 2 Then F = "a": F = "b"')).toBe('x')
  })
  it('elegir entre casos', async () => {
    const f = (v: string) => da(`Select Case ${v}\nCase 1, 2\nF = "a"\nCase 3 To 5\nF = "b"\nCase "Contado"\nF = "d"\nCase Is > 100\nF = "c"\nCase Else\nF = "e"\nEnd Select`)
    expect(await Promise.all(['2', '4', '101', '"contado"', '50'].map(f))).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  it('bucles', async () => {
    expect(await da('Dim i As Integer, s\nFor i = 1 To 10 Step 3\ns = s & i\nNext i\nF = s & "/" & i')).toBe('14710/13')
    expect(await da('Dim i, s\nFor i = 3 To 1 Step -1\nIf i = 1 Then Exit For\ns = s & i\nNext\nF = s')).toBe('32')
    expect(await da('Dim n\nDo\nn = n + 1\nLoop Until n >= 5\nDo While n < 8\nn = n + 1\nLoop\nWhile n < 10\nn = n + 1\nWend\nF = n')).toBe(10)
    expect(await da('Dim a, s\nFor Each a In Array("x", "y")\ns = s & a\nNext\nF = s')).toBe('xy')
    await expect(da('Dim i\nFor i = 1 To 2 Step 0\nNext')).rejects.toThrow('Step')
  })
  it('listas y colecciones', async () => {
    expect(await da('Dim a(2) As Integer\na(1) = 5\na (2) = 6\nF = a(0) + a(1) + a(2) & "," & UBound(a)')).toBe('11,2')
    expect(await da('Dim a() As String\nReDim a(1)\na(0) = "x"\nReDim Preserve a(5)\nF = a(0) & UBound(a)')).toBe('x5')
    await expect(da('Dim a(2)\na(3) = 1')).rejects.toThrow('La lista va de 0 a 2')
    expect(await da('Dim c As New Collection\nc.Add "uno", "a"\nc.Add "dos"\nc.Remove 1\nF = c.Count & c(1)')).toBe('1dos')
  })
  it('funciones propias, con datos opcionales y que se llaman a sí mismas', async () => {
    const otras = 'Function Fact(n As Integer) As Double\nIf n < 2 Then Return 1\nFact = n * Fact(n - 1)\nEnd Function\nFunction Iva(monto As Currency, Optional tasa As Double = 16)\nIva = monto * tasa / 100\nEnd Function'
    expect(await da('F = Fact(5) & "," & Iva(100) & "," & Iva(100, 8)', otras)).toBe('120,16,8')
    await expect(da('F = Sin(1)', 'Function Sin(n)\nSin = Sin(n)\nEnd Function')).rejects.toThrow('se llama a sí misma')
  })
  it('sigue una línea en la de abajo y admite comentarios', async () => {
    expect(await da("Dim a ' un dato\nRem otro\na = 1 + _\n  2\nF = a ' \"fin\"")).toBe(3)
  })
})

describe('código: fallos', () => {
  it('On Error GoTo, con Resume', async () => {
    expect(await da('On Error GoTo Mal\nDim x\nx = 1 / 0\nF = "no"\nExit Function\nMal:\nF = Err.Description & " " & Err.Line')).toBe('No se puede dividir entre cero. 4')
    expect(await da('Dim n\nOn Error GoTo Mal\nF = 10 / n\nF = F & "!"\nExit Function\nMal:\nn = 5\nResume')).toBe('2!')
    expect(await da('On Error Resume Next\nF = "a"\nF = 1 / 0\nF = F & Err.Number')).toBe('a1')
  })
  it('Try, Catch y Finally', async () => {
    expect(await da('Dim s\nTry\ns = "a"\nErr.Raise "ups"\ns = "no"\nCatch\ns = s & Err.Description\nFinally\ns = s & "."\nEnd Try\nF = s')).toBe('aups.')
    // Finally también se hace al salir antes de tiempo.
    const { m, dichos } = preparar([{ nombre: 'M', clase: 'modulo', codigo: 'Function F()\nDim i\nFor i = 1 To 3\nTry\nIf i = 2 Then Return i\nFinally\nMsgBox "fin " & i\nEnd Try\nNext\nEnd Function' }])
    expect(await m.llamarEn('M', 'F')).toBe(2)
    expect(dichos).toEqual(['fin 1', 'fin 2'])
  })
  it('un fallo llega hasta quien lo atiende y dice dónde fue', async () => {
    expect(await da('Try\nA\nCatch\nF = Err.Line\nEnd Try', 'Sub A()\nB\nEnd Sub\nSub B()\nErr.Raise 7, "", "mal"\nEnd Sub')).toBe(12)
    const e = await da('F = 1\nF = 1 / 0').catch((x) => x)
    expect(e).toBeInstanceOf(FalloCodigo)
    expect(e.lugar).toMatchObject({ unidad: 'M', rutina: 'F', linea: 3 })
  })
  it('se puede detener un bucle sin fin', async () => {
    const { m } = preparar([{ nombre: 'M', clase: 'modulo', codigo: 'Sub F()\nOn Error Resume Next\nDo\nLoop\nEnd Sub' }])
    setTimeout(() => m.detener(), 20)
    await expect(m.llamarEn('M', 'F')).rejects.toBeInstanceOf(Detenido)
  })
})

describe('código: formularios, módulos y clases', () => {
  it('usa los controles y los mensajes', async () => {
    const { m, dichos, controles } = preparar([{ nombre: 'frm', clase: 'formulario', codigo: `
Private veces As Integer
Private Sub btnAceptar_Click()
    veces = veces + 1
    If MsgBox("¿Seguro?", vbYesNo) = vbYes Then txtNombre.Text = txtNombre.Text & veces
    With lstDatos
        .AddItem "a" & veces
    End With
    Me.Caption = "Listo"
End Sub` }])
    const f = (await m.abrir('frm'))!
    expect(m.tiene(f, 'BTNACEPTAR_CLICK')).toBe(true)
    await m.llamar(f, 'btnAceptar_Click')
    await m.llamar(f, 'btnAceptar_Click')
    expect(controles.txtNombre.Text).toBe('Ana12')
    expect(controles.Me.Caption).toBe('Listo')
    expect(dichos).toEqual(['¿Seguro?', 'AddItem:a1', '¿Seguro?', 'AddItem:a2'])
  })
  it('los módulos se comparten y cada objeto tiene sus datos', async () => {
    const { m } = preparar([
      { nombre: 'Impuestos', clase: 'modulo', codigo: 'Public Const TASA = 16\nPublic usos As Integer\nPublic Function ConIva(n As Currency) As Currency\nusos = usos + 1\nReturn n * (1 + TASA / 100)\nEnd Function' },
      { nombre: 'Factura', clase: 'clase', codigo: 'Public cliente As String\nPrivate lineas As New Collection\nSub Class_Initialize(Optional n As String = "nadie")\ncliente = n\nEnd Sub\nPublic Sub Agregar(monto As Currency)\nlineas.Add monto\nEnd Sub\nProperty Get Total() As Currency\nDim x\nFor Each x In lineas\nTotal = Total + x\nNext\nEnd Property\nProperty Let Nota(s As String)\ncliente = cliente & s\nEnd Property' },
      { nombre: 'P', clase: 'modulo', codigo: 'Function F()\nDim a As New Factura, b As Factura\nSet b = New Factura("Eva")\na.Agregar 10\nb.Agregar 100\nb.Agregar ConIva(100)\nb.Nota = "!"\nF = a.cliente & a.Total & b.cliente & b.Total & "," & Impuestos.usos & (a Is b) & (b Is Nothing)\nEnd Function' },
    ])
    expect(await m.llamarEn('P', 'F')).toBe('nadie10Eva!216,1NoNo')
  })
})

describe('código: errores al escribir', () => {
  it('señala la línea y sugiere', () => {
    expect(dentro('txtNombr.Text = 1')).toEqual(['2: «txtNombr» no existe. ¿Querías decir «txtNombre»?'])
    expect(dentro('txtNombre.Txt = 1')).toEqual(['2: «txtNombre» no tiene «Txt». ¿Querías decir «Text»?'])
    expect(dentro('MsgB "Hola"')[0]).toContain('¿Querías decir «MsgBox»?')
    expect(dentro('total = 1')).toEqual(['2: «total» no existe. Si es una variable, decláralo antes: Dim total.'])
    expect(dentro('txtNombre = "a"')).toEqual(['2: «txtNombre» es un objeto. Indica qué parte quieres: txtNombre.Text.'])
    expect(dentro('Dim x\nx = Left("a")')).toEqual(['3: Faltan datos: es Left(texto, cuántas).'])
  })
  it('sigue revisando después de un error', () => {
    expect(dentro('Dim a As Cosa\na = 1 +\na = (2\nMsgBox a')).toEqual([
      '2: No existe el tipo «Cosa». Los más usados son String, Integer, Double, Currency, Boolean y Date.',
      '3: La línea está incompleta.',
      '4: Falta «)» al final de la línea.',
    ])
  })
  it('avisa de los bloques sin cerrar', () => {
    expect(dentro('If 1 = 1 Then\nMsgBox "a"')).toEqual(['2: Falta «End If»: aquí se cierra con «End Sub», en la línea 4.'])
    expect(dentro('For i = 1 To 2')).toContain('2: Falta «Next».')
    expect(dentro('Next')).toEqual(['2: «Next» no tiene un For abierto.'])
    expect(dentro('Exit For')).toEqual(['2: «Exit For» tiene que ir dentro de un For.'])
  })
  it('explica lo que no existe aquí', () => {
    expect(errores('Private Declare Function Beep Lib "kernel32" ()')[0]).toContain('no funcionaría en otros sistemas')
    expect(errores('Sub P(ByRef a)\nEnd Sub')[0]).toContain('ByRef no existe')
    expect(dentro('Dim s\ns = "abc')).toEqual(['3: Falta la comilla que cierra el texto.'])
  })
  it('acepta un código vacío o a medio escribir sin romperse', () => {
    const entero = 'Sub P()\nDim a(3) As Integer, i\nFor i = 0 To 3\nIf a(i) > 1 Then\na(i) = i\nElse\nMsgBox "x" & a(i), vbYesNo\nEnd If\nNext i\nSelect Case i\nCase 1 To 2: i = 3\nCase Else\nEnd Select\nTry\nWith txtNombre\n.Text = "a"\nEnd With\nCatch\nEnd Try\nEnd Sub'
    expect(errores(entero)).toEqual([])
    for (let i = 0; i < entero.length; i++) errores(entero.slice(0, i))
    for (let i = 0; i < entero.length; i += 3) errores(entero.slice(0, i) + entero.slice(i + 4))
  })
})

describe('código: módulos desde fuera', () => {
  const modulo: Unidad = { nombre: 'Caja', clase: 'modulo', codigo: 'Public saldo As Currency\nPrivate oculto\nPublic Const TOPE = 9\nPublic Property Let Doble(v)\nsaldo = v * 2\nEnd Property\nPublic Function Da()\nDa = saldo\nEnd Function' }
  const usa = (cuerpo: string): Unidad => ({ nombre: 'M', clase: 'modulo', codigo: `Public Function F()\n${cuerpo}\nEnd Function` })
  it('cambia sus variables y propiedades públicas', async () => {
    const { m } = preparar([modulo, usa('Caja.saldo = "7"\nF = Caja.Da() + 1\nCaja.Doble = 4\nF = F & "-" & Caja.saldo')])
    expect(await m.llamarEn('M', 'F')).toBe('8-8')
  })
  it('explica lo que no se puede', () => {
    const mal = (cuerpo: string) => traducir([modulo, usa(cuerpo)], contexto).errores.map((e) => e.mensaje)
    expect(mal('Caja.oculto = 1')).toEqual(['«oculto» es privado del módulo Caja.'])
    expect(mal('Caja.TOPE = 1')).toEqual(['«TOPE» es una constante: no se puede cambiar.'])
    expect(mal('Caja.nada = 1')).toEqual(['El módulo Caja no tiene una variable «nada».'])
  })
})

describe('código: cálculo exacto', () => {
  const coma = (0.5).toLocaleString().charAt(1)
  it('suma céntimos sin perder ninguno', async () => {
    expect(await da('Dim i, t As Currency\nFor i = 1 To 1000\nt = t + 0.1\nNext\nF = (t = 100) & " " & t')).toBe('Sí 100')
    expect(await da('F = (0.1 + 0.2 = 0.3) & (1.1 * 3 = 3.3) & (1 / 3 * 3 = 1)')).toBe('SíSíSí')
    expect(await da('Dim n\nDim x\nFor x = 0 To 1 Step 0.1\nn = n + 1\nNext\nF = n')).toBe(11)
  })
  it('no pierde cifras en los números largos', async () => {
    expect(await da('Const C = 12345678901234567.8901\nDim a As Currency\na = C + 0.0001\nF = a & ""')).toBe(`12345678901234567${coma}8902`)
    expect(await da('F = (99999999999999999999 + 1) & ""')).toBe('100000000000000000000')
    expect(await da('F = -12345678901234567.5 < -12345678901234567.4')).toBe(true)
    expect(await da('F = Igual(12345678901234567.25)\nEnd Function\nFunction Igual(a, Optional b = 12345678901234567.25)\nIgual = (a = b) & IsNumeric(a) & (a - b)')).toBe('SíSí0')
  })
  it('redondea los negativos como los positivos', async () => {
    expect(await da('F = Round(1.005, 2) & "|" & Round(-2.5) & "|" & CInt(-1.5) & "|" & Int(-1.2) & "|" & Fix(-1.8)')).toBe(`1${coma}01|-3|-2|-2|-1`)
    expect(await da('F = Format(12345678901234567.895, "0.00")')).toBe(`12345678901234567${coma}90`)
  })
  it('declara cifras y decimales, como PIC', async () => {
    expect(await da('Dim t As Decimal(7, 2)\nt = 12345.675\nF = t')).toBe(12345.68)
    expect(await da('Dim t As Decimal(5)\nt = 2.5\nF = t')).toBe(3)
    expect(await da('Dim t As Decimal(7, 2)\nt = 5\nOn Error Resume Next\nt = 99999.995\nF = t & "|" & (Err.Number <> 0)')).toBe('5|Sí')
    expect(await da('Dim l(2) As Decimal(4, 1)\nl(0) = 1.25\nF = l(0)')).toBe(1.3)
    expect(traducir([{ nombre: 'M', clase: 'modulo', codigo: 'Dim a As Decimal(40, 2)' }], contexto).errores[0].mensaje).toContain('Decimal(12, 2)')
  })
  it('redondea de las formas de COBOL', async () => {
    expect(await da('F = Round(2.5, 0, "par") & Round(2.5) & Round(2.9, 0, "cortar") & Round(2.1, 0, "alejar")')).toBe('2323')
  })
})

describe('código: vueltas, listas y consultas al depurar', () => {
  it('Continue pasa a la vuelta siguiente', async () => {
    expect(await da('Dim i, s\nFor i = 1 To 5\nIf i Mod 2 = 0 Then Continue For\ns = s & i\nNext\nF = s')).toBe('135')
    expect(await da('Dim i, s\nDo While i < 5\ni = i + 1\nIf i = 3 Then Continue Do\ns = s & i\nLoop\nF = s')).toBe('1245')
    expect(await da('Dim x, s\nFor Each x In Array(1, 2, 3)\nTry\nIf x = 2 Then Continue For\ns = s & x\nCatch\nEnd Try\nNext\nF = s')).toBe('13')
    expect(dentro('Continue For')[0]).toContain('tiene que ir dentro de un For')
  })
  it('calcula con listas', async () => {
    expect(await da('F = Sum(Array(1, 2.5, Nothing), 1) & "|" & CountA(Array("a", "", Nothing)) & "|" & Max(Array(3, 9)) & "|" & PadLeft(7, 3, "0")')).toBe(`${(4.5).toLocaleString()}|1|9|007`) // la coma o el punto, según el equipo
  })
  it('consulta con las variables de ese momento, sin cambiarlas', async () => {
    const t = traducir([{ nombre: 'M', clase: 'modulo', codigo: 'Dim suya\nFunction F(n)\nDim total\ntotal = n * 2\nsuya = 5\nF = total\nEnd Function\nFunction Mas(x)\nMas = x + suya\nEnd Function' }], contexto, true)
    const vistos: string[] = []
    const m: Maquina = new Maquina(t.programa, {
      async paso(l, v) {
        if (l.linea !== 6) return
        vistos.push(Object.keys(v.variables()).join(), texto(await v.evaluar(t.expresion('M', 'F', 'Mas(total) + n'))))
      },
    } as Anfitrion)
    expect(await m.llamarEn('M', 'F', [4])).toBe(8)
    expect(vistos[0].split(',')).toEqual(expect.arrayContaining(['n', 'total', 'suya']))
    expect(vistos[1]).toBe('17')
  })
})
