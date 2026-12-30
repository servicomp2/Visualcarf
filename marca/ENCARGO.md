# Encargo de marca: VisualCarf

VisualCarf es un IDE de escritorio open source, para Linux y Windows, que permite crear aplicaciones de negocio sin
programar: se arrastran controles a un formulario (como en Visual Basic 6), se conectan a bases de datos
(SQLite, PostgreSQL, MariaDB...) y se generan ejecutables ligeros. Público: personas de habla hispana que crean
sistemas de ventas, inventario o administración, muchas de ellas antiguas usuarias de VB6 o Access.

El nombre se escribe siempre "VisualCarf", con V y C mayúsculas.
Carácter: práctico, rápido, cercano y confiable. Nada infantil ni futurista.

## Entregables (todos dentro de esta carpeta)
- `icono.svg`: icono de la aplicación, vectorial real (sin imágenes incrustadas), viewBox 0 0 1024 1024, fondo de
  esquinas redondeadas y transparencia fuera de él. Debe reconocerse a 16 px: una sola idea, formas gruesas.
- `icono-16.svg`: variante simplificada para 16-24 px, si hace falta.
- `icono.png`: 1024x1024 con canal alfa, exportado de `icono.svg`.
- `logotipo.svg` y `logotipo-oscuro.svg`: símbolo + palabra "VisualCarf", para fondo claro y oscuro, con el texto
  convertido a trazados.
- `MARCA.md`: idea del símbolo, paleta en hexadecimal (claro y oscuro: fondo, superficie, borde, texto, texto
  secundario, acento, éxito, aviso, error) con contraste WCAG AA comprobado, y tipografía con licencia libre.

## Evitar
Degradados morado-azul, destellos o estrellas de "IA", llaves o corchetes de código, robots, y cualquier parecido
con los logotipos de Visual Studio, Visual Studio Code, Visual Basic, Access, Figma o Tauri.

## Comprobación
Exporta el icono a 16, 32, 48 y 256 px, míralo y corrige lo que no se distinga. No modifiques nada fuera de esta
carpeta.
