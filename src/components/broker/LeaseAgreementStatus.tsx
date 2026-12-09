import { useState } from 'react';
import { FileCheck2, Link2 } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DetailRow } from '../ui/DetailPanel';
import { useToast } from '../../contexts/ToastContext';
import { createLeaseRenewalSigningLink } from '../../lib/services/leasesService';
import { getSignedContractUrl } from '../../lib/services/storageService';
import type { Lease } from '../../types/domain';

type LeaseAgreementStatusProps = {
  lease: Lease;
};

export function LeaseAgreementStatus({ lease }: LeaseAgreementStatusProps) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const awaitingSignature = lease.requires_signature === true && !lease.agreement_signed_at;

  if (!lease.renewal_of_lease_id && !lease.agreement_signed_at && !lease.agreement_document_url) return null;

  const copySigningLink = async () => {
    setBusy(true);
    try {
      const { token } = await createLeaseRenewalSigningLink(lease.id);
      const url = `${window.location.origin}/sign/${token}`;
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      toast({ variant: 'success', title: 'קישור החתימה הועתק', description: url });
    } catch (e) {
      toast({ variant: 'error', title: e instanceof Error ? e.message : 'יצירת קישור נכשלה' });
    } finally {
      setBusy(false);
    }
  };

  const openDocument = async () => {
    const url = await getSignedContractUrl(lease.agreement_document_url!);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    else toast({ variant: 'error', title: 'לא ניתן לפתוח את המסמך' });
  };

  return (
    <DetailRow
      label="הסכם"
      value={
        <div className="flex flex-wrap items-center gap-2" data-testid={`lease-agreement-${lease.id}`}>
          {lease.renewal_of_lease_id ? <Badge variant="primary">חידוש</Badge> : null}
          {awaitingSignature ? (
            <Badge variant="warning">ממתין לחתימת השוכר</Badge>
          ) : lease.agreement_signed_at ? (
            <Badge variant="success">נחתם {new Date(lease.agreement_signed_at).toLocaleDateString('he-IL')}</Badge>
          ) : null}
          {awaitingSignature ? (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void copySigningLink()}>
              <Link2 className="h-4 w-4" />
              קישור לחתימה
            </Button>
          ) : null}
          {lease.agreement_document_url ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => void openDocument()}>
              <FileCheck2 className="h-4 w-4" />
              הסכם חתום
            </Button>
          ) : null}
        </div>
      }
    />
  );
}
