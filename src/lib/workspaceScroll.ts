/** Scroll main workspace list into view after KPI / filter drill-down (mobile-friendly). */
export function scrollToWorkspaceResults(behavior: ScrollBehavior = 'smooth') {
  requestAnimationFrame(() => {
    const el =
      document.querySelector<HTMLElement>('[data-workspace-results]') ??
      document.getElementById('kpi-active-filter-bar');
    if (!el) return;
    const header = document.querySelector<HTMLElement>('.workspace-frame main');
    const top = el.getBoundingClientRect().top + window.scrollY - 88;
    if (header) {
      header.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior });
      return;
    }
    window.scrollTo({ top: Math.max(0, top), behavior });
  });
}