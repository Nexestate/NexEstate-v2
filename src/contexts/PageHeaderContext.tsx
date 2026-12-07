import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type PageHeaderMeta = {
  title?: string;
  subtitle?: string;
};

type PageHeaderContextValue = {
  meta: PageHeaderMeta;
  setMeta: (meta: PageHeaderMeta) => void;
};

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null);

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<PageHeaderMeta>({});
  const value = useMemo(() => ({ meta, setMeta }), [meta]);
  return <PageHeaderContext.Provider value={value}>{children}</PageHeaderContext.Provider>;
}

export function usePageHeaderMeta() {
  const ctx = useContext(PageHeaderContext);
  if (!ctx) throw new Error('usePageHeaderMeta outside provider');
  return ctx;
}

/** קבע כותרת עמוד בסרגל העליון (מוחלף בין מסכים). */
export function useSetPageHeader(title?: string, subtitle?: string) {
  const { setMeta } = usePageHeaderMeta();
  useEffect(() => {
    if (!title) {
      setMeta({});
      return;
    }
    setMeta({ title, subtitle });
    return () => setMeta({});
  }, [title, subtitle, setMeta]);
}