const MOCK_MESSAGE_LOG_KEY = 'nexestate-tenant-message-log';

/** Removes only tenant messaging mock log — does not touch theme, VAT, or auth prefs. */
export function clearTenantMessagingMockStorage(): boolean {
  if (typeof localStorage === 'undefined') return false;
  if (!localStorage.getItem(MOCK_MESSAGE_LOG_KEY)) return false;
  localStorage.removeItem(MOCK_MESSAGE_LOG_KEY);
  return true;
}