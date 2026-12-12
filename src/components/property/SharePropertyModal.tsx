import { useState } from 'react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { usePropertyShares } from '../../hooks/usePropertyShares';
import { PERMISSION_LABELS, type PermissionLevel } from '../../lib/permissions';
import { validateEmail } from '../../lib/validation';
import { PropertyShareAccessList } from './PropertyShareAccessList';

interface SharePropertyModalProps {
  open: boolean;
  onClose: () => void;
  propertyId: string;
  propertyTitle: string;
}

export function SharePropertyModal({
  open,
  onClose,
  propertyId,
  propertyTitle,
}: SharePropertyModalProps) {
  const { user } = useAuth();
  const {
    shares,
    pendingInvites,
    loading,
    shareProperty,
    updatePermission,
    removeShare,
    updateInvitePermission,
    deleteInvite,
    resendInvite,
    refresh,
  } = usePropertyShares(propertyId);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<PermissionLevel>('view');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const resetForm = () => {
    setEmail('');
    setPermission('view');
    setMessage('');
    setError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSend = async () => {
    const emailCheck = validateEmail(email, true);
    if (!emailCheck.isValid) {
      setError(emailCheck.error ?? 'אימייל לא תקין');
      return;
    }
    if (!user) {
      setError('יש להתחבר תחילה');
      return;
    }

    setSending(true);
    setError('');
    setMessage('');

    const result = await shareProperty(
      email,
      permission,
      user.id,
    );

    setSending(false);

    if (!result.success) {
      setError(result.error ?? 'שגיאה בשליחה');
      return;
    }

    resetForm();
    setMessage(result.message ?? 'נשלח בהצלחה');
    await refresh();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`שיתוף — ${propertyTitle}`}
      className="max-h-[92dvh] max-w-2xl overflow-hidden"
    >
      <div className="max-h-[calc(92dvh-5rem)] space-y-6 overflow-y-auto pe-1">
        <section className="space-y-4">
          <h3 className="text-sm font-semibold">הזמנה חדשה</h3>

          <Input
            label="אימייל המוזמן"
            type="email"
            placeholder="guest@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="space-y-1.5">
            <label className="text-sm font-medium">רמת הרשאה</label>
            <div className="flex gap-2">
              {(['view', 'edit', 'admin'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPermission(p)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    permission === p
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border'
                  }`}
                >
                  {PERMISSION_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <p>
              {email ? (
                <>
                  הזמנה תישלח ל-<Badge variant="primary">{email}</Badge> עם הרשאת{' '}
                  {PERMISSION_LABELS[permission]}
                </>
              ) : (
                'המוזמן יקבל מייל עם קישור לצפייה בנכס'
              )}
            </p>
            <p>ההזמנה מעניקה גישה לנכס זה בלבד. היא אינה משנה את סוג החשבון של המוזמן ואינה מעבירה בעלות.</p>
          </div>

          {error && (
            <p className="text-sm text-destructive">
              {error}
              {error.includes('כבר נשלחה הזמנה') && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  ראה/י את ההזמנה ברשימה למטה — ניתן לערוך, לשלוח שוב או למחוק.
                </span>
              )}
            </p>
          )}
          {message && <p className="text-sm text-success">{message}</p>}

          <Button className="w-full" onClick={() => void handleSend()} disabled={!email || sending}>
            {sending ? 'שולח...' : 'שלח הזמנה'}
          </Button>
        </section>

        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">מי יש לו גישה לנכס</h3>
          <PropertyShareAccessList
            shares={shares}
            pendingInvites={pendingInvites}
            loading={loading}
            onUpdatePermission={updatePermission}
            onRemoveShare={removeShare}
            onUpdateInvitePermission={updateInvitePermission}
            onDeleteInvite={deleteInvite}
            onResendInvite={resendInvite}
          />
        </section>
      </div>
    </Modal>
  );
}
