import {
  DocumentProviderNotConfiguredError,
  type DocumentUnderstandingProvider,
  type DocumentUnderstandingProviderId,
} from './types';

function blockedProvider(
  id: Extract<DocumentUnderstandingProviderId, 'gemini' | 'openai' | 'claude'>,
  displayNameHe: string,
): DocumentUnderstandingProvider {
  return {
    id,
    displayNameHe,
    requiresNetwork: true,
    understand() {
      throw new DocumentProviderNotConfiguredError(id);
    },
  };
}

export const geminiDocumentUnderstandingStub = blockedProvider('gemini', 'Gemini — כבוי עד אישור');
export const openaiDocumentUnderstandingStub = blockedProvider('openai', 'OpenAI — כבוי עד אישור');
export const claudeDocumentUnderstandingStub = blockedProvider('claude', 'Claude — כבוי עד אישור');
