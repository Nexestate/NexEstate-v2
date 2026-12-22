import { claudeDocumentUnderstandingStub, geminiDocumentUnderstandingStub, openaiDocumentUnderstandingStub } from './externalProviderStub';
import { localHeuristicProvider } from './localHeuristicProvider';
import { mockDocumentUnderstandingProvider } from './mockProvider';
import type {
  DocumentUnderstandingInput,
  DocumentUnderstandingProvider,
  DocumentUnderstandingProviderId,
  DocumentUnderstandingResult,
} from './types';

const PROVIDERS: Record<DocumentUnderstandingProviderId, DocumentUnderstandingProvider> = {
  'local-heuristic': localHeuristicProvider,
  mock: mockDocumentUnderstandingProvider,
  gemini: geminiDocumentUnderstandingStub,
  openai: openaiDocumentUnderstandingStub,
  claude: claudeDocumentUnderstandingStub,
};

let activeProviderId: DocumentUnderstandingProviderId = 'local-heuristic';

export function listDocumentUnderstandingProviders(): DocumentUnderstandingProvider[] {
  return Object.values(PROVIDERS);
}

export function getDocumentUnderstandingProvider(
  id: DocumentUnderstandingProviderId = activeProviderId,
): DocumentUnderstandingProvider {
  return PROVIDERS[id];
}

/** Tests may switch to mock. Production stays on the local provider. */
export function setActiveDocumentUnderstandingProvider(id: DocumentUnderstandingProviderId): void {
  if (PROVIDERS[id].requiresNetwork) {
    throw new Error('אין להפעיל ספק חיצוני בלי אישור בעלים.');
  }
  activeProviderId = id;
}

export function understandLeaseDocument(
  input: DocumentUnderstandingInput,
  providerId?: DocumentUnderstandingProviderId,
): DocumentUnderstandingResult {
  return getDocumentUnderstandingProvider(providerId).understand(input);
}
