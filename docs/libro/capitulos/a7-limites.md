# Límites

Conocerlos antes evita sorpresas después. Son los de la versión %VERSION%.

## Números y datos

| Qué | {{Límite|límites}} |
|---|---|
| Cifras exactas de un número en SQLite | 15. Si no cabe, avisa y no lo guarda |
| Cifras exactas en PostgreSQL y MariaDB | 38 |
| Campos sin repetir en MariaDB | `Jose` y `José` cuentan como el mismo |
| Orden de las letras en PostgreSQL | El que tenga la base |
| Cambios en las tablas y los registros | No se deshacen. Haz copias |

## Aplicación

| Qué | Límite |
|---|---|
| Vueltas de un bucle de bloques | 100.000; después se detiene y avisa |
| Registros de un informe | 200.000 |
| Informe dentro de otro | No se puede |
| Gráficos | El cálculo es exacto; el dibujo, aproximado |
| SQL escrito a mano | No cambia solo al renombrar una tabla o un campo; se señala el error |
| De código a bloques | No hay vuelta, salvo **Deshacer** |

## Sistemas

| Qué | Límite |
|---|---|
| Linux y Windows | Solo de 64 bits |
| macOS, Android y iOS | No se generan aplicaciones para ellos |
| Motores de datos | SQLite, PostgreSQL y MariaDB |
| Firma del instalador de Windows | No se incluye: necesita un certificado tuyo |
