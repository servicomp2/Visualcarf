# El asistente de inteligencia artificial

Describes lo que necesitas y te propone las tablas y las ventanas. Es una ayuda opcional: todo lo de este libro se hace igual sin ella.

::: objetivos
- Conectar el asistente
- Pedir bien las cosas
- Revisar y aplicar una propuesta
- Saber qué se envía y qué no
:::

## Tres maneras de conectarlo

Pulsa **{{Asistente|asistente de inteligencia artificial}}** en la barra de herramientas. La primera vez pregunta cómo quieres usarlo.

@fig asistente | VisualCarf no cobra ni intermedia: la conexión es entre tú y el servicio que elijas. | 46

| Opción | Cuándo | Coste |
|---|---|---|
| **{{Claude Code}}, con tu suscripción** | Ya tienes Claude Code instalado | El de tu suscripción |
| **API de Claude** | Quieres escribir dentro de VisualCarf | Por uso, con una clave de Anthropic |
| **Otra API** | Usas OpenAI, OpenRouter u otro compatible | El del servicio |
| **Otra API**, con {{Ollama}} | Quieres que nada salga de tu equipo | Ninguno; necesita un equipo potente |

**Con Claude Code**, VisualCarf te da una orden: cópiala y pégala en una terminal. A partir de ahí escribes en Claude Code y las propuestas llegan al panel, que debe seguir abierto.

**Con una API**, pega tu {{clave de API}}. Se guarda en el almacén de contraseñas del sistema, no en el proyecto.

**Con Ollama**, la dirección es `http://localhost:11434/v1` y no hace falta clave.

## Pedir bien

El asistente no ve tu negocio. Cuéntaselo como a alguien que empieza hoy.

| En lugar de… | Escribe… |
|---|---|
| «Hazme un programa de clientes» | «Quiero guardar clientes con nombre, teléfono y ciudad, y buscarlos por nombre» |
| «Añade ventas» | «Cada factura es de un cliente y tiene varias líneas con producto, cantidad y precio» |
| «Mejóralo» | «En la ficha del cliente, pon el teléfono al lado del nombre y haz obligatorio el nombre» |

Pide **una cosa cada vez**. Cinco peticiones pequeñas salen mejor que una enorme, y son más fáciles de revisar.

## Revisar antes de aplicar

El asistente no toca nada. Enseña la **lista de cambios**, y tú decides: **{{Aplicar cambios}}** o **Descartar**. Léela siempre y hazte tres preguntas:

1. ¿Son correctos los **tipos**? Un teléfono es texto; un precio, decimal.
2. ¿Están bien las **relaciones**? Recuerda el {cap:bases}.
3. ¿Sobra algo que no has pedido?

::: atencion Qué se puede deshacer
**Deshacer** revierte los formularios, pero **no** quita las tablas ni los campos creados. Esos se eliminan a mano, en la estructura.
:::

::: ejemplo Una buena primera petición
«Quiero llevar las reparaciones de un taller de bicicletas. De cada cliente, nombre y teléfono. De cada reparación, el cliente, la fecha de entrada, qué le pasa a la bicicleta, el precio y si está entregada. Y un gráfico de reparaciones por mes.»
:::

## Qué se envía

Se envían los **nombres** de tus tablas, campos y formularios, y lo que escribes. **No** se envían los registros ni las contraseñas. Aun así, no escribas en la petición datos de personas reales.

::: consejo
El asistente se equivoca con mucha seguridad. Lo que has aprendido en este libro es lo que te permite notarlo. Úsalo para ir más rápido, no para dejar de mirar.
:::

::: resumen
- Es opcional y puedes elegir el servicio.
- Cuenta el qué y los detalles, en peticiones pequeñas.
- Nada cambia hasta que pulsas **Aplicar cambios**.
- **Deshacer** no quita tablas ni campos.
- Viajan los nombres, no los registros.
:::

::: preguntas
1. ¿Cuál de las opciones funciona sin enviar nada fuera de tu equipo?
2. Aplicas una propuesta, pulsas **Deshacer** y la tabla nueva sigue ahí. ¿Es un fallo?
3. ¿Ve el asistente los nombres de tus clientes?
:::

::: ejercicios
1. Escribe la petición para llevar los préstamos de una biblioteca escolar.
2. Sin aplicarla, compara la propuesta con las tablas que habrías hecho tú.
:::

::: soluciones
**Comprueba lo que sabes.** 1. **Otra API** con Ollama, en tu equipo. 2. No: **Deshacer** no quita tablas ni campos. 3. No: solo los nombres de las tablas, los campos y los formularios.

**Ejercicio 1.** Por ejemplo: «Quiero llevar los préstamos de una biblioteca escolar. De cada libro, título, autor y cuántos ejemplares hay. De cada alumno, nombre y curso. De cada préstamo, el libro, el alumno, la fecha de salida, la de devolución prevista y si se ha devuelto.»
:::
