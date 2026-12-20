import type { ReactNode } from 'react';
import { Building2, FileText, LayoutDashboard, Moon, Search, Sun, Users } from 'lucide-react';
import type { BrandKitTokens } from './brandKits';

type Mode = 'light' | 'dark';

function useTokens(kit: BrandKitTokens, mode: Mode) {
  return mode === 'dark' ? kit.dark : kit.light;
}

function Shell({
  kit,
  mode,
  children,
}: {
  kit: BrandKitTokens;
  mode: Mode;
  children: ReactNode;
}) {
  const t = useTokens(kit, mode);
  return (
    <div
      className="overflow-hidden rounded-2xl border shadow-sm"
      style={{ borderColor: t.border, background: t.bg, color: t.text }}
    >
      {children}
    </div>
  );
}

function StatCard({
  t,
  label,
  value,
  icon,
}: {
  t: ReturnType<typeof useTokens>;
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-xl p-3" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs" style={{ color: t.muted }}>
          {label}
        </span>
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ background: `${t.primary}22`, color: t.primary }}
        >
          {icon}
        </span>
      </div>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}

export function BrandUiShowcase({
  kit,
  mode,
  onModeChange,
}: {
  kit: BrandKitTokens;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
}) {
  const t = useTokens(kit, mode);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src={kit.logoMarkSvg} alt="" className="h-11 w-11 rounded-xl object-contain" />
          <div>
            <p className="font-bold">{kit.titleHe}</p>
            <p className="text-xs" style={{ color: t.muted }}>
              {kit.subtitleHe}
            </p>
          </div>
        </div>
        <ModeToggle mode={mode} onModeChange={onModeChange} t={t} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Shell kit={kit} mode={mode}>
          <div className="grid min-h-[420px] grid-cols-[220px_1fr]">
            <aside className="border-e p-3" style={{ borderColor: t.border, background: t.surface }}>
              <div className="mb-4 flex items-center gap-2">
                <img src={kit.faviconSvg} alt="" className="h-8 w-8 rounded-lg object-contain" />
                <span className="text-sm font-bold">
                  Nex<span style={{ color: t.primary }}>Estate</span>
                </span>
              </div>
              <nav className="space-y-1 text-sm">
                {[
                  { icon: <LayoutDashboard className="h-4 w-4" />, label: 'לוח בקרה', active: true },
                  { icon: <Building2 className="h-4 w-4" />, label: 'נכסים מנוהלים', active: false },
                  { icon: <Users className="h-4 w-4" />, label: 'שוכרים', active: false },
                  { icon: <FileText className="h-4 w-4" />, label: 'חוזים', active: false },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center gap-2 rounded-lg px-2 py-2"
                    style={{
                      background: row.active ? `${t.primary}18` : 'transparent',
                      color: row.active ? t.primary : t.text,
                    }}
                  >
                    {row.icon}
                    <span>{row.label}</span>
                  </div>
                ))}
              </nav>
            </aside>
            <main className="p-4">
              <h3 className="mb-3 text-lg font-bold">לוח בקרה</h3>
              <div className="mb-4 grid grid-cols-2 gap-2">
                <StatCard t={t} label="נכסים פעילים" value="12" icon={<Building2 className="h-4 w-4" />} />
                <StatCard t={t} label="חוזים פעילים" value="29" icon={<FileText className="h-4 w-4" />} />
                <StatCard t={t} label="הכנסה חודשית" value="₪ 184K" icon={<LayoutDashboard className="h-4 w-4" />} />
                <StatCard t={t} label="יחידות פנויות" value="3" icon={<Users className="h-4 w-4" />} />
              </div>
              <div className="rounded-xl p-3" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
                <p className="mb-2 text-sm font-semibold">חוזים — תצוגת טבלה</p>
                <table className="w-full text-start text-xs">
                  <thead style={{ color: t.muted }}>
                    <tr>
                      <th className="pb-2 font-medium">שוכר</th>
                      <th className="pb-2 font-medium">נכס</th>
                      <th className="pb-2 font-medium">סיום</th>
                      <th className="pb-2 font-medium">שכירות</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['חברת אלפא בע״מ', 'מגדל מרכז', '30.06.2027', '₪ 22/מ״ר'],
                      ['בטא לוגיסטיקה', 'מחסן צפון', '31.12.2026', '₪ 18,500'],
                    ].map((row) => (
                      <tr key={row[0]} className="border-t" style={{ borderColor: t.border }}>
                        {row.map((cell) => (
                          <td key={cell} className="py-2 pe-2">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </main>
          </div>
        </Shell>

        <div className="space-y-4">
          <Shell kit={kit} mode={mode}>
            <div className="p-5">
              <p className="mb-3 text-sm font-semibold">מסך התחברות</p>
              <div className="mx-auto max-w-sm space-y-3 rounded-2xl p-5" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
                <div className="flex flex-col items-center gap-2 text-center">
                  <img src={kit.logoSvg} alt="" className="h-14 w-14" />
                  <p className="text-lg font-extrabold">
                    Nex<span style={{ color: t.primary }}>Estate</span>
                  </p>
                  <p className="text-xs" style={{ color: t.muted }}>
                    ניהול נכסים ושכירות
                  </p>
                </div>
                <label className="block text-xs">
                  דוא״ל
                  <input
                    readOnly
                    className="mt-1 h-10 w-full rounded-lg px-3 text-sm"
                    style={{ border: `1px solid ${t.border}`, background: t.bg, color: t.text }}
                    value="broker@example.com"
                  />
                </label>
                <label className="block text-xs">
                  סיסמה
                  <input
                    readOnly
                    type="password"
                    className="mt-1 h-10 w-full rounded-lg px-3 text-sm"
                    style={{ border: `1px solid ${t.border}`, background: t.bg, color: t.text }}
                    value="••••••••"
                  />
                </label>
                <button
                  type="button"
                  className="h-10 w-full rounded-lg text-sm font-semibold"
                  style={{ background: t.primary, color: t.primaryFg }}
                >
                  כניסה
                </button>
              </div>
            </div>
          </Shell>

          <Shell kit={kit} mode={mode}>
            <div className="p-4">
              <p className="mb-3 text-sm font-semibold">כרטיס נכס וטופס</p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl p-3" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
                  <div
                    className="mb-2 flex h-24 items-end rounded-lg p-2 text-xs font-medium text-white"
                    style={{ background: `linear-gradient(135deg, ${t.primary}, ${t.accent})` }}
                  >
                    מגדל מרכז · תל אביב
                  </div>
                  <p className="font-semibold">מגדל מרכז</p>
                  <p className="text-xs" style={{ color: t.muted }}>
                    8 יחידות · תפוסה 92%
                  </p>
                  <button
                    type="button"
                    className="mt-2 rounded-lg px-3 py-1.5 text-xs font-medium"
                    style={{ background: `${t.primary}15`, color: t.primary }}
                  >
                    פתיחת נכס
                  </button>
                </div>
                <div className="space-y-2 rounded-xl p-3" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
                  <label className="block text-xs">
                    שם שוכר
                    <input
                      readOnly
                      className="mt-1 h-9 w-full rounded-lg px-2 text-sm"
                      style={{ border: `1px solid ${t.border}`, background: t.bg }}
                      value="חברת דוגמה בע״מ"
                    />
                  </label>
                  <label className="block text-xs">
                    חיפוש התאמה
                    <SearchMock t={t} />
                  </label>
                  <button
                    type="button"
                    className="h-9 rounded-lg px-3 text-xs font-semibold"
                    style={{ background: t.success, color: '#fff' }}
                  >
                    שמירת טיוטה
                  </button>
                </div>
              </div>
            </div>
          </Shell>
        </div>
      </div>
    </div>
  );
}

function ModeToggle({
  mode,
  onModeChange,
  t,
}: {
  mode: Mode;
  onModeChange: (m: Mode) => void;
  t: ReturnType<typeof useTokens>;
}) {
  return (
    <div className="flex rounded-lg p-1" style={{ background: t.surface, border: `1px solid ${t.border}` }}>
      <button
        type="button"
        className="flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium"
        style={{
          background: mode === 'light' ? t.primary : 'transparent',
          color: mode === 'light' ? t.primaryFg : t.muted,
        }}
        onClick={() => onModeChange('light')}
      >
        <Sun className="h-3.5 w-3.5" />
        בהיר
      </button>
      <button
        type="button"
        className="flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium"
        style={{
          background: mode === 'dark' ? t.primary : 'transparent',
          color: mode === 'dark' ? t.primaryFg : t.muted,
        }}
        onClick={() => onModeChange('dark')}
      >
        <Moon className="h-3.5 w-3.5" />
        כהה
      </button>
    </div>
  );
}

function SearchMock({ t }: { t: ReturnType<typeof useTokens> }) {
  return (
    <div
      className="mt-1 flex h-9 items-center gap-2 rounded-lg px-2 text-sm"
      style={{ border: `1px solid ${t.border}`, background: t.bg, color: t.muted }}
    >
      <Search className="h-4 w-4 shrink-0" />
      אמרטק…
    </div>
  );
}