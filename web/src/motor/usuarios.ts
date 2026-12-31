import { ADMINISTRADOR, type Permiso, type Proyecto } from '../nucleo/modelo'

export interface Usuario {
  id: number
  usuario: string
  nombre: string
  rol: string
  activo: boolean
}
export const TODOS: Permiso[] = ['ver', 'crear', 'cambiar', 'eliminar']

/** Lo que puede hacer en un formulario quien ha entrado. */
export function permisosDe(p: Proyecto, u: Usuario | null, formulario: string): Permiso[] {
  if (!p.roles?.length || !p.conexion || u?.rol === ADMINISTRADOR) return TODOS
  const rol = p.roles.find((r) => r.id === u?.rol)
  return rol ? (rol.formularios[formulario] ?? TODOS) : []
}
export const nombreRol = (p: Proyecto, id: string) => (id === ADMINISTRADOR ? 'Administración' : (p.roles?.find((r) => r.id === id)?.nombre ?? 'Rol eliminado'))
