# La gramática

La forma exacta de todo lo que se puede escribir, en una sola lista. `[ ]` es opcional, `{ }` se repite las veces que se quiera, también ninguna, y `/` separa alternativas.

## El archivo

```forma
archivo        = { declaración / constante / rutina / opción }
opción         = Option lo que sea hasta el final de la línea
declaración    = ( Public / Private / Dim ) [ Dim ] variable { , variable }
constante      = [ Public / Private ] Const nombre [ As tipo ] = fijo { , … }
variable       = nombre [ ( [ cálculo ] ) ] [ As [ New ] tipo ] [ = cálculo ]
tipo           = nombre / Decimal ( cifras [ , decimales ] )
fijo           = número / texto / True / False / Nothing / constante
               / - fijo / fijo & fijo
```

## Las rutinas

```forma
rutina         = [ Public / Private ] [ Static ] clase nombre [ ( [ datos ] ) ]
                     [ As tipo ] { orden }
                 End ( Sub / Function / Property )
clase          = Sub / Function / Property Get / Property Let / Property Set
datos          = dato { , dato }
dato           = [ Optional ] [ ByVal ] nombre [ ( ) ] [ As tipo ] [ = fijo ]
```

## Las órdenes

```forma
orden          = ( Dim / Static ) variable { , variable }
               / Const nombre = fijo
               / ReDim [ Preserve ] nombre ( cálculo ) [ As tipo ]
               / [ Set / Let ] destino = cálculo
               / [ Call ] miembro [ ( cálculos ) ]
               / miembro cálculo { , cálculo }
               / si / elegir / para / cada / hacer / mientras / con / intentar
               / Exit ( For / Do / Sub / Function / Property )
               / Continue ( For / Do )
               / Return [ cálculo ]
               / GoTo etiqueta
               / On Error ( GoTo etiqueta / GoTo 0 / Resume Next )
               / Resume [ Next / etiqueta ]
               / etiqueta :
destino        = nombre / miembro / miembro ( cálculo )
```

## Los bloques

```forma
si             = If cálculo Then { orden }
                 { ElseIf cálculo Then { orden } }
                 [ Else { orden } ]
                 End If
               / If cálculo Then orden { : orden } [ Else orden { : orden } ]
elegir         = Select Case cálculo { Case pruebas { orden } } End Select
pruebas        = Else / prueba { , prueba }
prueba         = cálculo [ To cálculo ] / Is comparación cálculo
para           = For nombre = cálculo To cálculo [ Step cálculo ]
                 { orden } Next [ nombre ]
cada           = For Each nombre In cálculo { orden } Next [ nombre ]
hacer          = Do [ condición ] { orden } Loop
               / Do { orden } Loop [ condición ]
condición      = ( While / Until ) cálculo
mientras       = While cálculo { orden } Wend
con            = With cálculo { orden } End With
intentar       = Try { orden } [ Catch { orden } ] [ Finally { orden } ] End Try
```

## Los cálculos

```forma
cálculo        = y { ( Or / Xor ) y }
y              = no { And no }
no             = Not no / comparado
comparado      = unido { ( = / <> / < / > / <= / >= / Like / Is ) unido }
unido          = suma { & suma }
suma           = resto { ( + / - ) resto }
resto          = entera { Mod entera }
entera         = producto { \ producto }
producto       = signo { ( * / ÷ ) signo }       ÷ es la barra de dividir
signo          = ( - / + ) signo / potencia
potencia       = miembro { ^ ( miembro / - signo ) }
miembro        = simple { . nombre / ! nombre / ( [ cálculos ] ) }
simple         = número / texto / # fecha # / True / False / Nothing / Null
               / nombre / New nombre [ ( [ cálculos ] ) ] / ( cálculo )
               / . nombre                         dentro de With
cálculos       = cálculo { , cálculo }
```

## Las piezas

```forma
nombre         = ( letra / _ ) { letra / cifra / _ }   / [ lo que sea ]
número         = cifras [ . cifras ] / . cifras
texto          = " { letra / "" } "
fecha          = día/mes/año [ hora ] / año-mes-día [ hora ]
hora           = horas:minutos [ :segundos ]
comentario     = ' hasta el final de la línea / Rem hasta el final
```

En `nombre`, los corchetes del final sí se escriben.
