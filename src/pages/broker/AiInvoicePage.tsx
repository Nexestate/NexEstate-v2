import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { extractLeaseDocumentLocally } from '../../lib/aiLease/extractLeaseDocument';
import { parseInvoiceText, type InvoiceExtraction } from '../../lib/invoices/parseInvoiceText';

type InvoiceQueueItem = {
  id: string;
  fileName: string;
  status: 'ready' | 'approved' | 'rejected' | 'error';
  extraction?: InvoiceExtraction;
  error?: string;
};

export function AiInvoicePage() {
  useSetPageHeader('חשבוניות', 'חילוץ מקומי ואישור אנושי — ללא שיוך הוצאה אוטומטי');
  const [items, setItems] = useState<InvoiceQueueItem[]>([]);
  const [busy, setBusy] = useState(false);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try {
      const next: InvoiceQueueItem[] = [];
      for (const file of Array.from(list)) {
        try {
          const extracted = await extractLeaseDocumentLocally(file);
          next.push({
            id: crypto.randomUUID(),
            fileName: file.name,
            status: 'ready',
            extraction: parseInvoiceText(extracted.text),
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
              {item.extraction ? (
                <>
                  <p>ספק: {item.extraction.vendor ?? 'לא זוהה'}</p>
                  <p>מספר: {item.extraction.invoice_number ?? 'לא זוהה'}</p>
                  <p>תאריך: {item.extraction.invoice_date ?? 'לא זוהה'}</p>
                  <p>סכום: {item.extraction.amount ?? 'לא זוהה'}</p>
                  <p>מע״מ: {item.extraction.vat_amount ?? 'לא זוהה'}</p>
                  <p className="text-xs text-muted-foreground">ודאות {Math.round(item.extraction.confidence * 100)}%</p>
                  {item.status === 'ready' ? (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, status: 'approved' } : row)))
                        }
                      >
                        אישור אנושי
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, status: 'rejected' } : row)))
                        }
                      >
                        דחייה
                      </Button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">האישור נשמר במסך זה. שיוך להוצאות יבוצע רק לאחר אישור נפרד.</p>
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
