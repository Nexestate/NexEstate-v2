import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type PageHeaderMeta = {
  title?: string;
  subtitle?: string;
  /** הצגת בורר מע״מ בהדר — רק במסכים עם סכומי שכירות/תשלומים רלוונטיים */
  showRentVat?: boolean;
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

export type SetPageHeaderOptions = {
  showRentVat?: boolean;
};

/** קבע כותרת עמוד בסרגל העליון (מוחלף בין מסכים). */
export function useSetPageHeader(title?: string, subtitle?: string, options?: SetPageHeaderOptions) {
  const { setMeta } = usePageHeaderMeta();
  const showRentVat = options?.showRentVat ?? false;

  useEffect(() => {
    if (!title) {
      setMeta({});
      return;
    }
    setMeta({ title, subtitle, showRentVat });
    return () => setMeta({});
  }, [title, subtitle, showRentVat, setMeta]);
}