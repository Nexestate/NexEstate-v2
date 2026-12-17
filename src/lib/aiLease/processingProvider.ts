import type { AiLeaseUploadDocumentKind } from './documentKind';

export type AiLeaseProviderIngestResult = {
  phase: 'ingest';
  providerId: string;
  documentKind: AiLeaseUploadDocumentKind;
  messageHe: string;
};

export type AiLeaseProviderExtractResult = {
  phase: 'extract';
  providerId: string;
  fixtureId: string | null;
  messageHe: string;
};

export interface AiLeaseProcessingProvider {
  id: string;
  displayNameHe: string;
  runIngestStub(input: {
    fileName: string;
    documentKind: AiLeaseUploadDocumentKind;
  }): Promise<AiLeaseProviderIngestResult>;
  runExtractStub(input: {
    fileName: string;
    documentKind: AiLeaseUploadDocumentKind;
    fixtureId: string | null;
  }): Promise<AiLeaseProviderExtractResult>;
}

const STUB_DELAY_MS = 80;

async function microDelay(): Promise<void> {
  await new Promise((r) => setTimeout(r, STUB_DELAY_MS));
}

export const AI_LEASE_STUB_PROCESSING_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-synthetic-stub',
  displayNameHe: 'ספק סינתטי (מקומי)',
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    const scanNote =
      documentKind === 'scan' ? ' — סימולציית OCR לסריקה (ללא שירות חיצוני)' : '';
    return {
      phase: 'ingest',
      providerId: 'nexestate-synthetic-stub',
      documentKind,
      messageHe: `קליטה מדומה לקובץ ${fileName} (${documentKind})${scanNote}`,
    };
  },
  async runExtractStub({ fixtureId, documentKind }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-synthetic-stub',
      fixtureId,
      messageHe: fixtureId
        ? `חילוץ שדות מפיקסציה ${fixtureId} (${documentKind}) — ללא מודל AI`
        : `חילוץ מ-JSON מקומי (${documentKind}) — ללא מודל AI`,
    };
  },
};

export const AI_LEASE_PROCESSING_PROVIDERS: readonly AiLeaseProcessingProvider[] = [
  AI_LEASE_STUB_PROCESSING_PROVIDER,
];

export function getAiLeaseProcessingProvider(id: string): AiLeaseProcessingProvider {
  const found = AI_LEASE_PROCESSING_PROVIDERS.find((p) => p.id === id);
  return found ?? AI_LEASE_STUB_PROCESSING_PROVIDER;
}
