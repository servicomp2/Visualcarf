# La base de datos desde el código

Aquí el código brilla. Sin abrir conexiones, sin cerrarlas y con las mismas órdenes para los tres motores.

::: objetivos
- Recorrer y filtrar una tabla
- Crear, cambiar y borrar registros
- Calcular totales
- Escribir SQL sin riesgos
- Agrupar cambios en una transacción
:::

## Las tablas, por su nombre

{{`DB`|DB}} es tu base de datos, y cada tabla está dentro con su nombre:

```vb trozo
Dim c
For Each c In DB.clientes
    lstNombres.AddItem c.nombre
Next
```

`c` es un registro, y sus campos se leen con un punto. No hay que abrir nada ni acordarse de cerrarlo.

## Filtrar, ordenar y limitar

Estas piezas se encadenan, y se leen de izquierda a derecha:

```vb trozo
Dim p
For Each p In DB.productos.Where("existencia < ?", 5).OrderBy("nombre").Limit(10)
    lstAgotados.AddItem p.nombre & ": " & p.existencia
Next
```

::: atencion La interrogación es tu escudo
Cada `?` se cambia por un dato, en orden. **No pegues nunca los datos dentro del texto.** Si alguien escribe `O'Brien` en una caja, la orden pegada se rompe; y si escribe algo con mala intención, podría borrar la tabla. Con `?` eso no puede ocurrir: lo que va ahí es siempre un dato, nunca una orden. El problema se llama {{inyección de SQL}}.
:::

Con varias condiciones: `.Where("ciudad = ? AND activo = ?", "Mérida", True)`. Para buscar una parte de un texto: `.Where("nombre LIKE ?", "%" & txtBuscar.Text & "%")`.

## Un registro

```vb trozo
Dim c As clientes
Set c = DB.clientes.Find(5)
If c Is Nothing Then
    MsgBox "No existe ese cliente."
Else
    c.telefono = "0414 555 0000"
    c.Save
End If
```

{{`Find`|Find}} busca por la clave y {{`First`|First}} da el primero de los que cumplan. Los dos devuelven {{`Nothing`|Nothing}} si no hay ninguno: **compruébalo siempre**.

Se usa `Set` para guardar un objeto en una variable. Para los datos normales, el signo igual a secas.

Para crear uno:

```vb trozo
Dim p As New productos
p.nombre = "Arroz 1 kg"
p.precio = 1.85
p.existencia = 40
p.Save
MsgBox "Guardado con el número " & p.id
```

Y para eliminarlo, `p.Delete`.

## Totales

```vb trozo
Dim desde As Date, ventas As Currency
desde = DateSerial(Year(Date), Month(Date), 1)
ventas = DB.facturas.Where("fecha >= ?", desde).Sum("total")
lblVentas.Caption = Format(ventas, "#,##0.00")
lblCuantas.Caption = DB.facturas.Where("fecha >= ?", desde).Count
```

Hay `Count`, `Sum`, `Avg`, `Min`, `Max` y `Exists`, que dice si hay alguno. Calcula la base de datos, no tu programa: con cien mil registros la respuesta es igual de rápida.

## Muchos a la vez

```vb trozo
Dim cuantos As Integer
cuantos = DB.productos.Where("existencia = ?", 0).Update("existencia", 10)
MsgBox cuantos & " productos repuestos"
DB.facturas.Where("total = ?", 0).Delete
```

`Delete` exige un `Where`. Es a propósito: así no se vacía una tabla por un despiste.

## Con SQL

Para preguntas que unen varias tablas, escribe la orden entera:

```vb trozo
Dim r
For Each r In DB.Query("SELECT c.nombre, SUM(f.total) AS total " & _
        "FROM facturas f JOIN clientes c ON c.id = f.cliente " & _
        "GROUP BY c.nombre ORDER BY total DESC")
    lstMejores.AddItem r.nombre & ": " & Format(r.total, "0.00")
Next
```

| Se escribe | Para |
|---|---|
| {{`DB.Query`|Query}} | Leer varios registros. Se recorren con `For Each` |
| `DB.Value` | Leer un solo dato |
| {{`DB.Execute`|Execute}} | Cambiar datos. Devuelve a cuántos afectó |
| {{`DB.OpenRecordset`|Recordset}} | Como en VB6, con `EOF` y `MoveNext` |

VisualCarf **comprueba el SQL mientras escribes**: una tabla o un campo que no existan se señalan en su línea. Es el mismo para SQLite, PostgreSQL y MariaDB.

::: atencion Al cambiar un nombre
Si cambias el nombre de un campo, el código se corrige solo… menos dentro del SQL escrito a mano. Ahí queda señalado como error para que lo cambies tú.
:::

## Transacciones

Todo o nada, también en código. Este es el botón **Cobrar** de la tienda: guarda la factura y descuenta las existencias.

```vb
Private Sub btnCobrar_Click()
    Dim linea
    If Not Ask("¿Cobrar " & Format(Me.total, "#,##0.00") & "?") Then Exit Sub
    DB.BeginTrans
    Try
        Me.Save True
        For Each linea In DB.lineas.Where("factura = ?", Me.id)
            DB.Execute "UPDATE productos SET existencia = existencia - ? " & _
                "WHERE id = ?", linea.cantidad, linea.producto
        Next
        DB.CommitTrans
        Notify "Cobrada", vbSuccess
    Catch
        DB.Rollback
        MsgBox "No se ha cobrado nada: " & Err.Description, vbCritical
    End Try
End Sub
```

{{`BeginTrans`|BeginTrans}} empieza, `CommitTrans` lo da por bueno y `Rollback` lo deshace todo. Si se te olvida terminarla, se deshace sola: nunca queda nada a medias.

::: resumen
- `DB.tabla` se recorre, se filtra con `Where`, se ordena y se limita.
- Los datos van en `?`, nunca pegados en el texto.
- `Find` y `First` pueden devolver `Nothing`.
- `New tabla` y `Save` crean; `Save` también cambia; `Delete` borra.
- `BeginTrans`, `CommitTrans` y `Rollback` hacen el todo o nada.
:::

::: preguntas
1. ¿Por qué se usa `?` en lugar de unir el dato con `&`?
2. ¿Qué pasa si escribes `DB.clientes.Delete` sin `Where`?
3. ¿Para qué sirve `Set`?
:::

::: ejercicios
1. Escribe una función que reciba la clave de un cliente y devuelva cuánto ha comprado.
2. Haz un botón que suba un 5 % los precios, redondeados, y que lo deshaga todo si algo falla.
3. Llena una lista con los clientes que no tienen ninguna factura.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Para que lo escrito sea siempre un dato y nunca una orden. 2. Avisa de que falta `Where` y no borra nada. 3. Para guardar un objeto en una variable.

**Ejercicios.**

```vb
Private Function Comprado(cliente As Integer) As Currency
    Return DB.facturas.Where("cliente = ?", cliente).Sum("total")
End Function

Private Sub btnSubir_Click()
    Dim p
    DB.BeginTrans
    Try
        For Each p In DB.productos
            p.precio = Round(p.precio * 1.05, 2)
            p.Save
        Next
        DB.CommitTrans
    Catch
        DB.Rollback
        MsgBox Err.Description, vbCritical
    End Try
End Sub

Private Sub btnSinCompras_Click()
    Dim c
    lstNombres.Clear
    For Each c In DB.clientes.OrderBy("nombre")
        If Not DB.facturas.Where("cliente = ?", c.id).Exists Then
            lstNombres.AddItem c.nombre
        End If
    Next
End Sub
```
:::
