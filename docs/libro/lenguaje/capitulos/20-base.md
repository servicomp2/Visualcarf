# La base de datos

`DB` es la base de la aplicación. Ya está conectada: no se abre ni se cierra, y se usa igual con SQLite, PostgreSQL y MariaDB.

## Tablas

`{{DB}}.tabla` son todos los registros de una tabla o de una consulta guardada. Se le van poniendo condiciones, y **no se lee nada hasta que hace falta**:

```vb trozo
Dim p
For Each p In DB.productos.Where("precio > ?", 10).OrderBy("nombre").Limit(20)
    lstNombres.AddItem p.nombre
Next
```

### Elegir registros

| Se escribe | Da |
|---|---|
| `.{{Where}}(condición [, datos …])` | Los que la cumplan. Si se repite, tienen que cumplir todas |
| `.{{OrderBy}}(orden)` | Ordenados: `"nombre"`, `"total DESC, fecha"`. Solo vale el último |
| `.{{Limit}}(cuántos)` | Solo los primeros |

Sin `OrderBy`, salen por su clave. La condición y el orden se escriben en {{SQL}}, {cap:sql}. Cada `{{?|? en una consulta}}` se cambia por un dato, en orden.

::: atencion Los datos, siempre en ?
No pegues un dato dentro del texto con `&`. Con `?`, lo que escriba una persona es siempre un dato y nunca una orden, y no hay que preocuparse de comillas, fechas ni decimales.
:::

Un `?` puede recibir una lista o una colección, dentro de `IN`:

```vb trozo
Dim c
For Each c In DB.clientes.Where("ciudad IN (?)", Array("Mérida", "Caracas"))
    lstNombres.AddItem c.nombre
Next
```

### Leer uno

| Se escribe | Da |
|---|---|
| `.{{Find}}(clave)` | El registro con esa clave, o `Nothing` |
| `DB.clientes(5)` | Lo mismo que `Find` |
| `.{{First}}` | El primero, o `Nothing` |

### Calcular

| Se escribe | Da |
|---|---|
| `.{{Count}}` | Cuántos hay |
| `.{{Exists}}` | Si hay alguno |
| `.{{Sum}}(campo)` | La suma. Sin registros, 0 |
| `.{{Avg}}(campo)` | El promedio. Sin registros, `Nothing` |
| `.Min(campo)`, `.Max(campo)` | El más bajo y el más alto. Sin registros, `Nothing` |

Calcula la base, sin traer los registros. Después de `Limit` no se pueden usar, salvo `Exists`.

### Cambiar varios

| Se escribe | Hace |
|---|---|
| `.{{Update}}(campo, valor)` | Cambia ese campo en todos los elegidos. **Sin `Where`, en toda la tabla** |
| `.Delete` | Los borra. Exige un `Where` |

Los dos devuelven cuántos registros cambiaron, y no se admiten después de `Limit`.

```vb trozo
Dim n As Integer
n = DB.productos.Where("existencia = ?", 0).Update("existencia", 10)
Notify n & " productos repuestos"
```

## Registros

Un {{registro}} tiene sus campos como propiedades. Sale de `Find`, `First`, `For Each`, `tblUno.Row` o `New`:

```vb trozo
Dim p As New productos
p.nombre = "Arroz 1 kg"
p.precio = 1.85
p.Save
MsgBox "Guardado con el número " & p.id
```

| Se escribe | Es o hace |
|---|---|
| `p.nombre`, `p!nombre`, `p("nombre")` | Un campo. Se lee y se cambia; con paréntesis, solo se lee |
| `p.{{Save|Save, de un registro}}` | Lo crea si es nuevo o guarda lo que cambió |
| `p.Delete` | Lo borra. Después vuelve a ser nuevo |
| `p.{{Reload}}` | Vuelve a leerlo y olvida lo que no se guardó |
| `p.IsNew` | Si todavía no está en la base |

- Al dar valor a un campo se convierte a su tipo, y si no se puede, da error ahí mismo. En un campo entero no se admiten decimales.
- Un campo vacío es `Nothing`.
- `Save` guarda **solo los campos cambiados**, así no pisa lo que otra persona cambió en los demás.
- Si un campo se llama como un método, `p.Save` es el campo. Evítalo.
- Los registros de una consulta guardada solo se leen, y una tabla sin clave no admite cambios de esta manera.

## Consultas en SQL

| Se escribe | Hace |
|---|---|
| `DB.{{Query}}(sql [, datos …])` | Lee y da un `Recordset` |
| `DB.{{OpenRecordset}}(sql [, datos …])` | Lo mismo |
| `DB.{{Value|Value, de DB}}(sql [, datos …])` | El primer dato de la primera fila, o `Nothing` |
| `DB.{{Execute}}(sql [, datos …])` | Cambia datos. Devuelve cuántos registros |

```vb trozo
Dim deuda As Currency, r
deuda = DB.Value("SELECT SUM(total) FROM facturas WHERE cliente = ?", 3)
DB.Execute "UPDATE productos SET precio = ROUND(precio * ?, 2)", 1.05
For Each r In DB.Query("SELECT ciudad, COUNT(*) AS cuantos FROM clientes GROUP BY ciudad")
    lstCiudad.AddItem r.ciudad & ": " & r.cuantos
Next
```

Si el SQL está escrito tal cual, se comprueba mientras escribes, con las tablas de tu base. Si lo compones con variables, se comprueba al ejecutarlo.

## Recordset

El resultado de una consulta. Con `For Each` no hace falta nada más. También se recorre como en Visual Basic 6:

```vb trozo
Dim r As Recordset
Set r = DB.OpenRecordset("SELECT nombre, precio FROM productos ORDER BY nombre")
Do Until r.EOF
    lstNombres.AddItem r!nombre & ": " & r!precio
    r.MoveNext
Loop
r.Close
```

| Se escribe | Es o hace |
|---|---|
| `r.nombre`, `r!nombre`, `r("nombre")` | Una columna de la fila actual |
| `r.{{Fields}}` | Los nombres de las columnas, en una lista |
| `r.Fields("nombre")`, `r.Fields(0)` | Una columna, por su nombre o su posición, desde 0 |
| `r.{{EOF}}` | Si se ha pasado del último |
| `r.{{BOF}}` | Si se está antes del primero, o no hay ninguno |
| `r.MoveNext`, `r.MovePrevious` | Avanza y retrocede. Pasarse dos veces da error |
| `r.MoveFirst`, `r.MoveLast` | Va al primero y al último. Sin filas, dan error |
| `r.{{RecordCount}}` | Cuántas filas hay. Es exacto desde el principio |
| `r.Close` | Lo cierra. No es obligatorio |

Un `Recordset` **solo se lee**: no hay `Edit`, `AddNew` ni `Update`. Para cambiar un registro, búscalo en su tabla. Las filas se leen todas al abrirlo, así que pon un `LIMIT` si pueden ser muchísimas.

## Transacciones

Varios cambios que se guardan **todos o ninguno**:

| Se escribe | Hace |
|---|---|
| `DB.{{BeginTrans}}` | La empieza |
| `DB.{{CommitTrans}}` | Lo guarda todo |
| `DB.{{Rollback}}` | Lo deshace todo |

```vb
Private Sub btnTraspasar_Click()
    DB.BeginTrans
    Try
        DB.Execute "UPDATE productos SET existencia = existencia - ? WHERE id = ?", 5, 1
        DB.Execute "UPDATE productos SET existencia = existencia + ? WHERE id = ?", 5, 2
        DB.CommitTrans
    Catch
        DB.Rollback
        MsgBox "No se ha cambiado nada: " & Err.Description, vbCritical
    End Try
End Sub
```

- Si el evento termina con una {{transacción|transacciones}} abierta, se deshace y da un error.
- Una dentro de otra cuenta como la misma: solo guarda el `CommitTrans` de fuera. Si la de dentro hace `Rollback`, la de fuera tampoco se puede guardar.
- Al deshacer, los registros que tenías en variables vuelven a como estaban.
- No dejes un mensaje esperando respuesta con una transacción abierta: los demás podrían quedarse esperando.
