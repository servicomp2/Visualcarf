/**
 * Pone el cursor en un campo al aparecer. Sustituye a `autofocus`, que WebKit repite al dibujar: si para entonces ya se
 * escribe en otro campo, le quita el cursor.
 */
export function enfocar(e: HTMLElement) {
  // Un ajuste de Svelte puede desactivar el campo en este mismo momento.
  queueMicrotask(() => e.isConnected && e.focus())
}
