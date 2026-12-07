/** Global sidebar active state — never highlight global CRM modules while inside property workspace. */

const PROPERTY_WORKSPACE = /^\/broker\/properties\/[^/]+/;

const GLOBAL_ONLY_PREFIXES = [
  '/broker/units',
  '/broker/tenants',
  '/broker/leases',
  '/broker/payments',
] as const;

export function isInsidePropertyWorkspace(pathname: string): boolean {
  return PROPERTY_WORKSPACE.test(pathname);
}

export function isBrokerGlobalNavActive(
  to: string,
  pathname: string,
  search: string,
  end?: boolean,
): boolean {
  if (isInsidePropertyWorkspace(pathname)) {
    if (to === '/broker/properties') return false;
    if (GLOBAL_ONLY_PREFIXES.some((p) => to === p || to.startsWith(`${p}?`))) return false;
  }

  if (to === '/broker/properties') {
    return pathname === '/broker/properties';
  }

  const [toPath, toQuery] = to.split('?');
  if (toQuery) {
    const expected = new URLSearchParams(toQuery);
    const current = new URLSearchParams(search);
    for (const [k, v] of expected.entries()) {
      if (current.get(k) !== v) return false;
    }
    return pathname === toPath || (!end && pathname.startsWith(`${toPath}/`));
  }

  if (end) return pathname === toPath;
  if (pathname === toPath) return true;
  if (toPath === '/broker') return pathname === '/broker';
  return pathname.startsWith(`${toPath}/`);
}