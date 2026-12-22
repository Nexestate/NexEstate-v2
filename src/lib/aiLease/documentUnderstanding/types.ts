import type { AiLeaseExtraction } from '../types';

export type DocumentUnderstandingProviderId =
  | 'local-heuristic'
  | 'mock'
  | 'gemini'
  | 'openai'
  | 'claude';

export type DocumentUnderstandingInput = {
  fileName: string;
  text: string;
  pageCount: number;
};

export type FieldSource = {
  field: string;
  page: number | null;
  snippet: string | null;
  providerId: DocumentUnderstandingProviderId;
};

export type DocumentUnderstandingResult = {
  providerId: DocumentUnderstandingProviderId;
  extraction: AiLeaseExtraction;
  sources: FieldSource[];
  inventedFieldKeys: string[];
};

export interface DocumentUnderstandingProvider {
  id: DocumentUnderstandingProviderId;
  displayNameHe: string;
  /** External providers stay disabled until owner approval. */
  requiresNetwork: boolean;
  understand(input: DocumentUnderstandingInput): DocumentUnderstandingResult;
}

export class DocumentProviderNotConfiguredError extends Error {
  readonly providerId: DocumentUnderstandingProviderId;

  constructor(providerId: DocumentUnderstandingProviderId) {
    super(`ספק הבנת המסמכים ${providerId} אינו מופעל. אין קריאה חיצונית ואין שליחת מסמכים.`);
    this.name = 'DocumentProviderNotConfiguredError';
    this.providerId = providerId;
  }
}
