export type LeaseFileRestoreSource = 'server' | 'device';

export function shouldRestoreLeaseFileFromServer(item: {
  storagePath?: string;
  storageStatus?: string;
}): boolean {
  return item.storageStatus === 'saved' && Boolean(item.storagePath);
}

export function leaseFileRestoreLabelHe(source: LeaseFileRestoreSource | undefined): string | null {
  if (source === 'server') return 'המסמך נטען מהאחסון הפרטי בשרת.';
  if (source === 'device') return 'המסמך נטען מהמכשיר. זו אינה הוכחה שהקובץ נשמר בשרת.';
  return null;
}
