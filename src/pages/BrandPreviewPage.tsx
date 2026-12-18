const OPTIONS = [
  {
    id: 'a',
    title: 'חלופה א׳ — גושי מבנה ואות N',
    body: 'שני נפחי מבנה גאומטריים עם פתח כניסה. מזוהה עם נכסים וניהול, בלי אייקון בית גנרי.',
    src: '/brand-alternatives/option-a-plot.svg',
    png: '/brand-alternatives/option-a-plot-192.png',
    favicon: '/brand-alternatives/option-a-plot-32.png',
  },
  {
    id: 'b',
    title: 'חלופה ב׳ — אבן ראשה ואות N',
    body: 'משושה אדריכלי עם אות N פנימית. נקי בקטן, מתאים לאייקון אפליקציה ול־Favicon.',
    src: '/brand-alternatives/option-b-keystone.svg',
    png: '/brand-alternatives/option-b-keystone-192.png',
    favicon: '/brand-alternatives/option-b-keystone-32.png',
  },
  {
    id: 'c',
    title: 'חלופה ג׳ — תוכנית קומה',
    body: 'קווי תוכנית עם נקודת מיקום. מדגיש ניהול שטחים ויחידות, בלי מראה של מערכת אנליטיקה.',
    src: '/brand-alternatives/option-c-floorplan.svg',
    png: '/brand-alternatives/option-c-floorplan-192.png',
    favicon: '/brand-alternatives/option-c-floorplan-32.png',
  },
] as const;

function PreviewCard({
  title,
  src,
  dark,
}: {
  title: string;
  src: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${dark ? 'border-slate-700 bg-slate-950 text-slate-50' : 'border-border bg-white text-slate-900'}`}
    >
      <p className="mb-3 text-xs font-semibold">{dark ? 'רקע כהה' : 'רקע בהיר'}</p>
      <div className="flex items-center gap-3">
        <img src={src} alt="" className="h-12 w-12 rounded-xl" />
        <div>
          <p className="text-lg font-extrabold">
            Nex<span className="text-primary">Estate</span>
          </p>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{title}</p>
        </div>
      </div>
      <div className={`mt-4 rounded-xl p-3 ${dark ? 'bg-slate-900' : 'bg-slate-50'}`}>
        <p className="mb-2 text-[11px] font-semibold">תצוגת תפריט</p>
        <div className="flex items-center gap-2 text-sm">
          <img src={src} alt="" className="h-8 w-8 rounded-lg" />
          <span>לוח בקרה</span>
        </div>
      </div>
    </div>
  );
}

export function BrandPreviewPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 p-6" dir="rtl">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">תצוגה לבחירת הבעלים — המיתוג החי לא הוחלף</p>
        <h1 className="text-page-title">שלוש חלופות מיתוג מקוריות</h1>
        <p className="text-meta">
          החלופות מוצגות על רקע בהיר וכהה ובתוך תפריט. הבחירה הסופית תחליף לוגו, אייקון ו־Favicon רק לאחר אישור.
        </p>
      </header>
      {OPTIONS.map((option) => (
        <section key={option.id} className="space-y-3">
          <h2 className="text-section-title">{option.title}</h2>
          <p className="text-sm text-muted-foreground">{option.body}</p>
          <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
            <img src={option.png} alt="" className="h-12 w-12 rounded-xl" />
            <img src={option.favicon} alt="" className="h-8 w-8 rounded-md" />
            <span>PNG 192 ו־Favicon 32</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <PreviewCard title={option.title} src={option.src} />
            <PreviewCard title={option.title} src={option.src} dark />
          </div>
        </section>
      ))}
    </main>
  );
}
