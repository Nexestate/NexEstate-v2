import { FileUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fileContentHash } from '../../lib/aiLease/fileContentHash';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { extractLeaseDocumentLocally } from '../../lib/aiLease/extractLeaseDocument';
import {
  assignInvoiceDraft,
  loadInvoiceQueue,
  saveInvoiceQueue,
  type InvoiceQueueItem,
} from '../../lib/invoices/invoiceQueueStore';
import { invoiceNetAmount, parseInvoiceText } from '../../lib/invoices/parseInvoiceText';
import { downloadInvoiceSource, persistInvoiceDraftToServer, restoreInvoiceDraftsFromServer } from '../../lib/invoices/invoiceServerStore';
import { createOperatingExpense } from '../../lib/finance/operatingExpensesService';
import { fetchAccessiblePropertyIds, fetchProperties } from '../../lib/services';

export function AiInvoicePage() {
  useSetPageHeader('חשבוניות', 'חילוץ מקומי ואישור אנושי — ללא שיוך הוצאה אוטומטי');
  const { user } = useAuth();
  const userId = user?.id ?? 'anon';
  const [items, setItems] = useState<InvoiceQueueItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [hydratedUser, setHydratedUser] = useState<string | null>(null);
  const [serverNoticeHe, setServerNoticeHe] = useState<string | null>(null);
  const sources = useRef(new Map<string, File>());
  const [uploading, setUploading] = useState(false);
  const [properties, setProperties] = useState<Array<{ id: string; title: string; units: Array<{ id: string; unit_number: string }> }>>([]);
  const [postingId, setPostingId] = useState<string | null>(null);

  useEffect(() => {
    sources.current.clear();
    let cancelled = false;
    const local = loadInvoiceQueue(userId);
    setItems(local);
    setHydratedUser(userId);
    if (!user?.id) return;
    void fetchAccessiblePropertyIds(user.id, user.role).then(async (ids) => {
      const rows = await fetchProperties(undefined, { portfolio: 'managed' });
      if (cancelled) return;
      setProperties(
        rows
          .filter((row) => ids.includes(row.id))
          .map((row) => ({
            id: row.id,
            title: row.title,
            units: row.units.map((unit) => ({ id: unit.id, unit_number: unit.unit_number })),
          })),
      );
    }).catch(() => { if (!cancelled) setServerNoticeHe('טעינת הנכסים נכשלה.'); });
    void restoreInvoiceDraftsFromServer(user.id).then((serverItems) => {
      if (cancelled || serverItems.length === 0) return;
      setItems((cur) => {
        const byId = new Map(cur.map((row) => [row.id, row]));
        for (const row of serverItems) {
          const local = byId.get(row.id);
          if (!local) {
            byId.set(row.id, row);
            continue;
          }
          const localTime = Date.parse(local.savedAt ?? '') || 0;
          const serverTime = Date.parse(row.savedAt ?? '') || 0;
          if (serverTime > localTime) byId.set(row.id, row);
        }
        return [...byId.values()];
      });
      setServerNoticeHe('טיוטות חשבונית שוחזרו מהשרת כשהיו זמינות. קבצים לא נשלחו לספק AI חיצוני.');
    }).catch(() => { if (!cancelled) setServerNoticeHe('שחזור הטיוטות נכשל.'); });
    return () => { cancelled = true; };
  }, [user?.id, userId]);

  useEffect(() => {
    if (hydratedUser !== userId) return;
    saveInvoiceQueue(userId, items);
  }, [hydratedUser, items, userId]);

  async function saveToServer(item: InvoiceQueueItem) {
    if (!user?.id) return;
    const file = sources.current.get(item.id);
    if (!file && !item.sourcePath) {
      setServerNoticeHe('המקור אינו זמין במכשיר. בחרו את הקובץ מחדש.');
      return;
    }
    setUploading(true);
    try {
      const result = await persistInvoiceDraftToServer({ userId: user.id, item, file });
      if (result.sourcePath) {
        sources.current.delete(item.id);
        patch(item.id, (row) => ({ ...row, sourcePath: result.sourcePath }));
      }
      setServerNoticeHe(result.messageHe);
    } catch {
      setServerNoticeHe('שמירת הטיוטה בשרת נכשלה.');
    } finally {
      setUploading(false);
    }
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try {
      const next: InvoiceQueueItem[] = [];
      for (const file of Array.from(list)) {
        try {
          const contentHash = await fileContentHash(file);
          const extracted = await extractLeaseDocumentLocally(file, { contentHash });
          const extraction = parseInvoiceText(extracted.text);
          const duplicate = [...items, ...next].find(
            (row) =>
              (contentHash && row.contentHash === contentHash) || (row.extraction?.invoice_number &&
              extraction.invoice_number &&
              row.extraction.invoice_number === extraction.invoice_number &&
              row.extraction.amount === extraction.amount &&
              row.extraction.vendor === extraction.vendor),
          );
          const id = !duplicate && contentHash ? contentHash : crypto.randomUUID();
          if (!duplicate) sources.current.set(id, file);
          next.push({
            id,
            contentHash,
            fileName: file.name,
            status: duplicate ? 'error' : 'ready',
            extraction,
            error: duplicate ? 'נמצאה חשבונית כפולה. השתמשו בטיוטה הקיימת.' : undefined,
          });
        } catch (err) {
          next.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            status: 'error',
            error: err instanceof Error ? err.message : 'החילוץ נכשל',
          });
        }
      }
      setItems((prev) => [...next, ...prev]);
    } finally {
      setBusy(false);
    }
  }

  function patch(id: string, updater: (item: InvoiceQueueItem) => InvoiceQueueItem) {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...updater(row), savedAt: new Date().toISOString() } : row)));
  }

  return (
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription="הקבצים מעובדים במחשב. אין ספק AI חיצוני ואין רישום הוצאה אוטומטי."
      breadcrumbs={[
        { label: 'לוח בקרה', to: '/broker' },
        { label: 'חשבוניות' },
      ]}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">העלאת חשבוניות</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <FileUp className="h-4 w-4" />
            <span>בחרו PDF, DOCX או סריקה</span>
            <input
              type="file"
              className="hidden"
              multiple
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"
              onChange={(e) => void onFiles(e.target.files)}
            />
          </label>
          {busy ? <p className="text-sm text-muted-foreground">מעבד במחשב...</p> : null}
          {serverNoticeHe ? <p className="text-sm text-muted-foreground">{serverNoticeHe}</p> : null}
          <p className="text-xs text-muted-foreground">
            החילוץ מקומי. לשמירת המקור והטיוטה באחסון הפרטי לחצו על שמירה בשרת.
          </p>
        </CardContent>
      </Card>

      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <Card key={item.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">{item.fileName}</CardTitle>
              <Badge variant={item.status === 'approved' ? 'success' : item.status === 'error' ? 'destructive' : 'outline'}>
                {item.status === 'approved' ? 'אושר' : item.status === 'rejected' ? 'נדחה' : item.status === 'error' ? 'שגיאה' : 'ממתין לאישור'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {item.error ? <p>{item.error}</p> : null}
              {item.status !== 'error' && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={uploading} onClick={() => void saveToServer(item)}>
                    שמירה בשרת
                  </Button>
                  {item.sourcePath && <Button size="sm" variant="outline" onClick={() => {
                    void downloadInvoiceSource(userId, item.sourcePath!, item.fileName)
                      .catch((error) => setServerNoticeHe(error.message));
                  }}>הורדת המקור</Button>}
                </div>
              )}
              {item.extraction ? (
                <>
                  <fieldset disabled={item.status !== 'ready'} className="min-w-0 space-y-2">
                  <Input
                    label="ספק"
                    value={item.extraction.vendor ?? ''}
                    onChange={(e) =>
                      patch(item.id, (row) => ({
                        ...row,
                        extraction: row.extraction ? { ...row.extraction, vendor: e.target.value } : row.extraction,
                      }))
                    }
                  />
                  <Input
                    label="מספר חשבונית"
                    value={item.extraction.invoice_number ?? ''}
                    onChange={(e) =>
                      patch(item.id, (row) => ({
                        ...row,
                        extraction: row.extraction
                          ? { ...row.extraction, invoice_number: e.target.value }
                          : row.extraction,
                      }))
                    }
                  />
                  <Input
                    label="תאריך"
                    type="date"
                    value={item.extraction.invoice_date ?? ''}
                    onChange={(e) =>
                      patch(item.id, (row) => ({
                        ...row,
                        extraction: row.extraction ? { ...row.extraction, invoice_date: e.target.value } : row.extraction,
                      }))
                    }
                  />
                  <Input
                    label="סכום כולל מע״מ"
                    value={item.extraction.amount?.toString() ?? ''}
                    onChange={(e) =>
                      patch(item.id, (row) => ({
                        ...row,
                        extraction: row.extraction
                          ? { ...row.extraction, amount: Number(e.target.value) || null }
                          : row.extraction,
                      }))
                    }
                  />
                  <Input
                    label="מע״מ (ריק = לא ידוע)"
                    value={item.extraction.vat_amount?.toString() ?? ''}
                    onChange={(e) =>
                      patch(item.id, (row) => ({
                        ...row,
                        extraction: row.extraction
                          ? { ...row.extraction, vat_amount: e.target.value === '' ? null : Number(e.target.value) }
                          : row.extraction,
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    מקור: ״{item.extraction.source_snippet}״ · ודאות {Math.round(item.extraction.confidence * 100)}%
                  </p>
                  <Input
                    label="קטגוריית הוצאה (טיוטה)"
                    value={item.expenseCategory ?? ''}
                    onChange={(e) => patch(item.id, (row) => assignInvoiceDraft(row, { expenseCategory: e.target.value }))}
                  />
                  <label className="block text-sm">
                    שיוך לנכס
                    <select
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      value={item.propertyHint ?? ''}
                      onChange={(e) => patch(item.id, (row) => assignInvoiceDraft(row, { propertyHint: e.target.value }))}
                    >
                      <option value="">בחרו נכס לפני רישום הוצאה</option>
                      {properties.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    שיוך ליחידה
                    <select
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      value={item.unitHint ?? ''}
                      onChange={(e) => patch(item.id, (row) => assignInvoiceDraft(row, { unitHint: e.target.value }))}
                    >
                      <option value="">כל הנכס</option>
                      {(properties.find((row) => row.id === item.propertyHint)?.units ?? []).map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          יחידה {unit.unit_number}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Input
                    label="שיוך לספק (טיוטה)"
                    value={item.vendorHint ?? item.extraction.vendor ?? ''}
                    onChange={(e) => patch(item.id, (row) => assignInvoiceDraft(row, { vendorHint: e.target.value }))}
                  />
                  </fieldset>
                  {item.status === 'approved' && !item.expensePosted && (
                    <Button size="sm" variant="outline" onClick={() => patch(item.id, (row) => ({
                      ...row, status: 'ready', error: undefined,
                    }))}>חזרה לעריכה ואישור מחדש</Button>
                  )}
                  {item.status === 'ready' ? (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          patch(item.id, (row) => ({
                            ...row,
                            status: 'approved',
                            expensePosted: false,
                            savedAt: new Date().toISOString(),
                          }))
                        }
                      >
                        אישור אנושי
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => patch(item.id, (row) => ({ ...row, status: 'rejected' }))}
                      >
                        דחייה
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-muted-foreground">
                        {item.status === 'approved'
                          ? item.expensePosted
                            ? 'החשבונית אושרה וההוצאה נרשמה.'
                            : 'החשבונית אושרה כטיוטה. רישום הוצאה דורש אישור נוסף ושיוך לנכס.'
                          : 'האישור והשיוך נשמרים כטיוטה. רישום הוצאה יבוצע רק לאחר אישור נפרד.'}
                      </p>
                      {item.status === 'approved' && !item.expensePosted ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={postingId !== null}
                          onClick={() => {
                            const net = invoiceNetAmount(item.extraction?.amount ?? null, item.extraction?.vat_amount ?? null);
                            const property = properties.find((row) => row.id === item.propertyHint);
                            if (!user?.id || !property || !item.extraction?.invoice_date || net === null || !item.sourcePath ||
                                (item.unitHint && !property.units.some((unit) => unit.id === item.unitHint))) {
                              patch(item.id, (row) => ({
                                ...row,
                                error: 'דרושים מקור שמור, נכס ויחידה תואמים, תאריך, סכום כולל ומע״מ. אם אין מע״מ הזינו 0.',
                              }));
                              return;
                            }
                            setPostingId(item.id);
                            void createOperatingExpense({
                              managerId: user.id,
                              propertyId: property.id,
                              unitId: item.unitHint || null,
                              category: item.expenseCategory || 'חשבונית',
                              amount: net,
                              vatAmount: item.extraction.vat_amount ?? null,
                              expenseDate: item.extraction.invoice_date,
                              description: item.extraction.invoice_number
                                ? `חשבונית ${item.extraction.invoice_number}`
                                : item.fileName,
                              documentPath: item.sourcePath,
                            })
                              .then((result) => {
                                patch(item.id, (row) => ({
                                  ...row,
                                  expensePosted: result.saved,
                                  error: result.saved ? undefined : result.messageHe,
                                }));
                              })
                              .catch((err: unknown) => {
                                patch(item.id, (row) => ({
                                  ...row,
                                  error: err instanceof Error ? err.message : 'רישום ההוצאה נכשל',
                                }));
                              })
                              .finally(() => setPostingId(null));
                          }}
                        >
                          רישום הוצאה אחרי אישור
                        </Button>
                      ) : null}
                    </div>
                  )}
                </>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </BrokerWorkspaceShell>
  );
}
