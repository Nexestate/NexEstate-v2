import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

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

const PageHeaderMetaContext = createContext<PageHeaderMeta>({});
const PageHeaderSetMetaContext = createContext<((meta: PageHeaderMeta) => void) | null>(null);

function sameMeta(a: PageHeaderMeta, b: PageHeaderMeta): boolean {
  return a.title === b.title && a.subtitle === b.subtitle && Boolean(a.showRentVat) === Boolean(b.showRentVat);
}

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [meta, setMetaState] = useState<PageHeaderMeta>({});
  const setMeta = useCallback((next: PageHeaderMeta) => {
    setMetaState((prev) => (sameMeta(prev, next) ? prev : next));
  }, []);

  return (
    <PageHeaderSetMetaContext.Provider value={setMeta}>
      <PageHeaderMetaContext.Provider value={meta}>{children}</PageHeaderMetaContext.Provider>
    </PageHeaderSetMetaContext.Provider>
  );
}

export function usePageHeaderMeta(): PageHeaderContextValue {
  const meta = useContext(PageHeaderMetaContext);
  const setMeta = useContext(PageHeaderSetMetaContext);
  if (!setMeta) throw new Error('usePageHeaderMeta outside provider');
  return useMemo(() => ({ meta, setMeta }), [meta, setMeta]);
}

export type SetPageHeaderOptions = {
  showRentVat?: boolean;
};

/** קבע כותרת עמוד בסרגל העליון (מוחלף בין מסכים). */
export function useSetPageHeader(title?: string, subtitle?: string, options?: SetPageHeaderOptions) {
  const setMeta = useContext(PageHeaderSetMetaContext);
  const showRentVat = options?.showRentVat ?? false;

  useEffect(() => {
    if (!setMeta || !title) return;
    setMeta({ title, subtitle, showRentVat });
    return () => setMeta({});
  }, [title, subtitle, showRentVat, setMeta]);
}
