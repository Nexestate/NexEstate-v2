import { localHeuristicProvider } from './localHeuristicProvider';
import type { DocumentUnderstandingInput, DocumentUnderstandingProvider } from './types';

/** Deterministic stand-in for provider-swap tests. Does not call a network. */
export const mockDocumentUnderstandingProvider: DocumentUnderstandingProvider = {
  id: 'mock',
  displayNameHe: 'ספק מדומה לבדיקות',
  requiresNetwork: false,
  understand(input: DocumentUnderstandingInput) {
    const result = localHeuristicProvider.understand(input);
    return { ...result, providerId: 'mock' };
  },
};
