# El lenguaje

Todo lo que se puede escribir en el código. El {cap:lenguaje} lo explica paso a paso. Las reglas completas, con cada función y su resultado, están en un libro aparte: *Referencias del lenguaje VisualCarf*.

## Funciones

@ref funciones

## Constantes

@ref constantes

## Partes de los controles

Cada control tiene las que le corresponden. El editor enseña solo las suyas al escribir el punto.

@ref miembros

## Me: el formulario

@ref me

## Otros formularios

@ref otro

## Application: la aplicación

@ref aplicacion

## Reports: los informes

@ref informeCodigo

## DB: la base de datos

@ref db

## DB.tabla: una tabla

@ref tabla

## Un registro

@ref registro

## Recordset

@ref recordset

## Diferencias con Visual Basic 6

| En VB6 | Aquí |
|---|---|
| `ByRef` cambia la variable de fuera | No existe: la función devuelve el resultado |
| Se puede usar una variable sin declarar | `Dim` es obligatorio |
| `Declare` llama a Windows | No existe: el programa funciona también en Linux |
| ADO, DAO, cadenas de conexión | `DB`, ya conectada |
| `On Error GoTo` | Funciona, y además hay `Try… Catch` |
| `Round` redondea al par | `Round(2.5)` da 3. Para el par: `Round(2.5, 0, "par")` |
