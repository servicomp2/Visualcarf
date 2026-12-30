# VisualCarf

## Un control completa la V

La pieza ámbar ocupa el extremo derecho de la V, como un botón que se arrastra hasta su lugar en un formulario. La separación deja ver que es una pieza independiente. La base verde petróleo (`#005961`) mantiene el contraste con la letra marfil (`#FFFDF5`, 7.93∶1) y con el control (`#FFBE45`, 4.88∶1).

## Aplicación

- De 16 a 24 px usa `icono-16.svg`. Los vértices rectos preservan el perfil y a 16 px queda una fila de píxeles entre el control y la V.
- Para tamaños mayores usa `icono.svg`. El original de 1024 × 1024 también está en `icono.png` con transparencia. En `exportaciones/` están las pruebas revisadas a 16, 32, 48 y 256 px.
- Usa `logotipo.svg` sobre fondos claros y `logotipo-oscuro.svg` sobre oscuros. El segundo lleva un filete turquesa para separar el símbolo del fondo. Conserva las proporciones y deja alrededor al menos un cuarto de la altura del símbolo.
- Escribe siempre **VisualCarf** en una sola palabra, con V y C mayúsculas.

## Paleta de interfaz

Cada par de cifras indica el contraste del color **sobre fondo / sobre superficie**, en ese orden. Los dos primeros colores sirven de base. Usa el borde para delimitar controles sobre cualquiera de ellos.

| Uso | Claro | Contraste claro | Oscuro | Contraste oscuro |
|---|---|---|---|---|
| Fondo | `#F4F8F8` | — | `#0E1D21` | — |
| Superficie | `#FFFFFF` | — | `#192D32` | — |
| Borde | `#77898B` | 3,42∶1 / 3,66∶1 | `#799397` | 5,29∶1 / 4,40∶1 |
| Texto | `#162E33` | 13,33∶1 / 14,26∶1 | `#F4FAFA` | 16,36∶1 / 13,61∶1 |
| Texto secundario | `#486166` | 6,18∶1 / 6,61∶1 | `#AFC5C8` | 9,57∶1 / 7,96∶1 |
| Acento | `#005961` | 7,55∶1 / 8,07∶1 | `#61D9D2` | 10,16∶1 / 8,45∶1 |
| Éxito | `#17673D` | 6,45∶1 / 6,90∶1 | `#74DA9D` | 10,08∶1 / 8,38∶1 |
| Aviso | `#864900` | 6,62∶1 / 7,08∶1 | `#FFBE45` | 10,44∶1 / 8,68∶1 |
| Error | `#B02736` | 6,15∶1 / 6,58∶1 | `#FF9098` | 7,97∶1 / 6,63∶1 |

Contraste comprobado con luminancia relativa sRGB según WCAG 2.2. Se suma 0,05 a cada luminancia y se divide la mayor ajustada por la menor. Los valores se verificaron antes de redondear. El texto, el acento y los tres estados superan 4,5∶1 para texto normal (AA, criterio 1.4.3). El borde supera 3∶1 para componentes gráficos (1.4.11).

En botones con relleno de acento usa el color de superficie del mismo tema para la etiqueta. Acompaña cada estado con texto, por ejemplo «Venta guardada», «Quedan dos unidades» o «Error de conexión».

## Tipografía

**IBM Plex Sans**, licencia libre SIL Open Font License 1.1. Usa Regular 400 para el contenido, Medium 500 para etiquetas y Bold 700 para títulos. Activa cifras tabulares en columnas de importes. El nombre del logotipo parte de Bold 700 con espaciado ajustado a mano. Ambos SVG contienen los contornos y se pueden usar sin instalar la fuente.
