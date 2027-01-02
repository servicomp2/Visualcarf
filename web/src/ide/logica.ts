// Nombres y opciones del editor de acciones.
import type { Accion, Clase, Control, Entrada, Grafico, Operacion, Operador, Tabla, Tipo } from '../nucleo/modelo'

export const ACCIONES: [string, [Accion['tipo'], string][]][] = [
  ['Registro', [['guardar', 'Guardar el registro'], ['validar', 'Comprobar los datos'], ['nuevo', 'Empezar un registro nuevo'], ['eliminar', 'Eliminar el registro'], ['primero', 'Ir al primer registro'], ['anterior', 'Ir al anterior'], ['siguiente', 'Ir al siguiente'], ['ultimo', 'Ir al último registro'], ['refrescar', 'Actualizar los datos']]],
  ['Condiciones', [['si', 'Si… si no…'], ['preguntar', 'Preguntar sí o no']]],
  ['Otras tablas', [['crear_registro', 'Crear un registro en'], ['cambiar_registros', 'Cambiar registros de'], ['borrar_registros', 'Borrar registros de'], ['buscar', 'Buscar un registro en'], ['cuenta', 'Contar o sumar registros de'], ['transaccion', 'Todo o nada']]],
  ['Bucles', [['repetir', 'Repetir varias veces'], ['mientras', 'Repetir mientras'], ['por_cada', 'Por cada registro de'], ['romper', 'Salir del bucle'], ['continuar', 'Pasar a la siguiente vuelta']]],
  ['Mensajes y datos', [['mensaje', 'Mostrar un mensaje'], ['notificar', 'Mostrar un aviso breve'], ['notificar_sistema', 'Notificación del sistema'], ['pedir', 'Pedir un dato']]],
  ['Errores', [['intentar', 'Intentar… si falla…'], ['marcar_error', 'Marcar un error en'], ['detener', 'Terminar aquí']]],
  ['Controles y variables', [['poner', 'Poner un valor en'], ['sumar', 'Sumar a'], ['calcular', 'Calcular'], ['mostrar', 'Mostrar'], ['ocultar', 'Ocultar'], ['activar', 'Activar'], ['desactivar', 'Desactivar'], ['enfocar', 'Llevar el cursor a']]],
  ['Ventanas y tiempo', [['abrir', 'Abrir un formulario'], ['informe', 'Abrir o imprimir un informe'], ['cerrar', 'Cerrar este formulario'], ['salir', 'Salir de la aplicación'], ['esperar', 'Esperar']]],
  ['Procedimientos', [['llamar', 'Usar un procedimiento'], ['codigo', 'Usar una función escrita en código'], ['devolver', 'Devolver un valor']]],
  ['Administración', [['respaldar', 'Hacer una copia de seguridad'], ['restaurar', 'Restaurar una copia'], ['usuarios', 'Administrar los usuarios'], ['cambiar_clave', 'Cambiar mi contraseña'], ['cerrar_sesion', 'Cerrar la sesión']]],
]
export const CUENTAS: [Grafico['calculo'], string][] = [['contar', 'Cantidad de registros'], ['sumar', 'Suma de'], ['promedio', 'Promedio de'], ['minimo', 'Mínimo de'], ['maximo', 'Máximo de']]
export const CLASES: [Clase, string][] = [['informacion', 'Información'], ['exito', 'Correcto'], ['aviso', 'Advertencia'], ['error', 'Error']]
export const ENTRADAS: [Entrada, string][] = [['texto', 'Texto'], ['parrafo', 'Texto largo'], ['numero', 'Número'], ['fecha', 'Fecha'], ['lista', 'Elegir de una lista'], ['contrasena', 'Contraseña']]
export const OPERACIONES: [Operacion, string][] = [['+', 'más'], ['-', 'menos'], ['*', 'por'], ['/', 'entre'], ['%', '% de']]

const SIN_VALOR: [Operador, string][] = [['vacio', 'está vacío'], ['no_vacio', 'no está vacío']]
const VALIDEZ: [Operador, string][] = [['valido', 'es válido'], ['no_valido', 'no es válido']]
const MARCA: [Operador, string][] = [['marcado', 'es sí'], ['no_marcado', 'es no']]
const ORDEN: [Operador, string][] = [['igual', 'es igual a'], ['distinto', 'es distinto de'], ['mayor', 'es mayor que'], ['mayor_igual', 'es mayor o igual que'], ['menor', 'es menor que'], ['menor_igual', 'es menor o igual que']]
const TEXTO: [Operador, string][] = [['contiene', 'contiene'], ['no_contiene', 'no contiene'], ['empieza', 'empieza por'], ['termina', 'termina en']]
export const llevaValor = (o: Operador) => ![...SIN_VALOR, ...VALIDEZ, ...MARCA].some(([k]) => k === o)

export const SISTEMA: [string, string][] = [['registro_nuevo', 'El registro es nuevo'], ['hay_cambios', 'Hay cambios sin guardar'], ['fecha', 'La fecha de hoy'], ['hora', 'La hora'], ['vuelta', 'La vuelta del bucle'], ['error', 'El error ocurrido'], ['afectados', 'Registros cambiados'], ['tecla', 'La tecla pulsada'], ['soltado', 'Lo que se ha soltado'], ['usuario', 'El usuario que ha entrado'], ['nombre_usuario', 'El nombre del usuario'], ['rol', 'El rol del usuario']]

/** Comparaciones que tienen sentido con un control. Sin él, las de una variable. */
export function operadoresDe(c: Control | undefined): [Operador, string][] {
  if (!c) return [...SIN_VALOR, ...ORDEN, ...TEXTO, ...MARCA]
  if (c.tipo === 'casilla' || c.tipo === 'interruptor') return MARCA.map(([k, t]) => [k, t === 'es sí' ? 'está marcado' : 'no está marcado'])
  if (['numero', 'deslizador', 'progreso', 'fecha', 'hora', 'fecha_hora', 'calendario'].includes(c.tipo)) return [...SIN_VALOR, ...VALIDEZ, ...ORDEN]
  return [...SIN_VALOR, ...VALIDEZ, ...ORDEN, ...TEXTO]
}
export function operadoresDeSistema(nombre: string): [Operador, string][] {
  if (nombre === 'registro_nuevo' || nombre === 'hay_cambios') return MARCA
  return ['error', 'tecla', 'soltado', 'usuario', 'nombre_usuario', 'rol'].includes(nombre) ? [...SIN_VALOR, ...ORDEN.slice(0, 2), ...TEXTO] : ORDEN
}
export function operadoresDeCampo(tipo: Tipo | undefined): [Operador, string][] {
  if (tipo === 'booleano') return MARCA
  return tipo === 'texto' || tipo === 'texto_largo' || tipo === 'otro' ? [...SIN_VALOR, ...ORDEN, ...TEXTO] : [...SIN_VALOR, ...ORDEN]
}
/** Reglas de un control: lo vacío lo decide «Obligatorio». */
export const operadoresDeRegla = (c: Control) => operadoresDe(c).filter(([k]) => llevaValor(k))

export const tablaDe = (tablas: Tabla[], nombre: string) => tablas.find((t) => t.nombre === nombre)
