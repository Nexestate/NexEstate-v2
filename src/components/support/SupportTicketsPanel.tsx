import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  appendSupportTicketMessage,
  fetchMySupportTickets,
  fetchSupportTicketMessages,
  setMySupportTicketStatus,
  type SupportTicket,
  type SupportTicketMessage,
} from '../../lib/services/supportTicketsService';
import { ServiceError } from '../../lib/services/serviceHelpers';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardTitle } from '../ui/Card';

const STATUS_LABEL: Record<SupportTicket['status'], string> = {
  open: 'פתוח',
  in_progress: 'בטיפול',
  resolved: 'נפתר',
};

export function SupportTicketsPanel() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTickets = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const rows = await fetchMySupportTickets(user.id);
      setTickets(rows);
    } catch (err) {
      setError(err instanceof ServiceError ? err.message : 'שגיאה בטעינת פניות');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const openTicket = async (id: string) => {
    setActiveId(id);
    setError('');
    try {
      const msgs = await fetchSupportTicketMessages(id);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  };

  const sendReply = async () => {
    if (!activeId || !reply.trim()) return;
    try {
      await appendSupportTicketMessage(activeId, reply, false);
      setReply('');
      const msgs = await fetchSupportTicketMessages(activeId);
      setMessages(msgs);
      await loadTickets();
    } catch (err) {
      setError(err instanceof ServiceError ? err.message : 'שגיאה בשליחה');
    }
  };

  const active = tickets.find((t) => t.id === activeId);

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <CardTitle className="text-base">הפניות שלי</CardTitle>
        <p className="text-xs text-muted-foreground">
          תמיכה אסינכרונית — לא צ׳אט חי. תשובות יופיעו כאן ויישלחו גם כהתראה כשזה יופעל.
        </p>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {loading ? (
          <p className="text-sm text-muted-foreground">טוען...</p>
        ) : tickets.length === 0 ? (
          <p className="text-sm text-muted-foreground">אין פניות קודמות.</p>
        ) : (
          <ul className="space-y-2">
            {tickets.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => openTicket(t.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-start text-sm hover:bg-muted/40"
                >
                  <span className="font-medium">{t.subject}</span>
                  <Badge variant={t.status === 'resolved' ? 'success' : 'warning'}>{STATUS_LABEL[t.status]}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
        {active && (
          <div className="rounded-xl border border-border/60 p-3">
            <p className="text-sm font-semibold">{active.subject}</p>
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto text-sm">
              <MessageBubble body={active.message} staff={false} />
              {messages.map((m) => (
                <MessageBubble key={m.id} body={m.body} staff={m.is_staff} />
              ))}
            </div>
            {active.status !== 'resolved' && (
              <div className="mt-3 space-y-2">
                <textarea
                  className="w-full min-h-20 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="הודעת המשך..."
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={sendReply} disabled={!reply.trim()}>
                    שלח המשך
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (!activeId) return;
                      try {
                        await setMySupportTicketStatus(activeId, 'resolved');
                        await loadTickets();
                      } catch (err) {
                        setError(err instanceof ServiceError ? err.message : 'שגיאה בסגירת הפנייה');
                      }
                    }}
                  >
                    סמן כנפתר
                  </Button>
                </div>
              </div>
            )}
            {active.status === 'resolved' && (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    if (!activeId) return;
                    try {
                      await setMySupportTicketStatus(activeId, 'open');
                      await loadTickets();
                    } catch (err) {
                      setError(err instanceof ServiceError ? err.message : 'שגיאה בפתיחה מחדש');
                    }
                  }}
                >
                  פתח מחדש
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MessageBubble({ body, staff }: { body: string; staff: boolean }) {
  return (
    <div className={staff ? 'rounded-lg bg-primary/10 px-3 py-2' : 'rounded-lg bg-muted/50 px-3 py-2'}>
      <p className="text-[10px] font-semibold text-muted-foreground">{staff ? 'צוות NexEstate' : 'אתם'}</p>
      <p className="mt-1 whitespace-pre-wrap">{body}</p>
    </div>
  );
}