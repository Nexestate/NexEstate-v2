/** Remove crawler shell from layout once React boots (content remains in DOM for no-JS users until reload). */
export function detachPublicStaticShell(): void {
  const el = document.getElementById('public-static-content');
  if (!el) return;
  el.setAttribute('aria-hidden', 'true');
  el.remove();
}