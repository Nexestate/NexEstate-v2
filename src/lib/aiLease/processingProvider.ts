import type { AiLeaseUploadDocumentKind } from './documentKind';
import { inferUploadDocumentKind } from './documentKind';
import { resolveSyntheticFixtureId } from './fixtureId';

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
  supportedKinds: readonly AiLeaseUploadDocumentKind[];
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

export interface AiLeaseExternalOcrProvider extends AiLeaseProcessingProvider {
  kind: 'external';
  requiresEdgeFunction: boolean;
}

const STUB_DELAY_MS = 80;
async function microDelay(): Promise<void> {
  await new Promise((r) => setTimeout(r, STUB_DELAY_MS));
}

export const AI_LEASE_STUB_PROCESSING_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-synthetic-stub',
  displayNameHe: 'ספק סינתטי (מקומי)',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    const scanNote = documentKind === 'scan' ? ' — סימולציית OCR' : '';
    return {
      phase: 'ingest',
      providerId: 'nexestate-synthetic-stub',
      documentKind,
      messageHe: `קליטה מדומה לקובץ ${fileName} (${documentKind})${scanNote}`,
    };
  },
  async runExtractStub({ fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-synthetic-stub',
      fixtureId,
      messageHe: fixtureId ? `חילוץ מפיקסציה ${fixtureId}` : 'חילוץ מ-JSON מקומי',
    };
  },
};

export const AI_LEASE_MOCK_OCR_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-mock-ocr',
  displayNameHe: 'OCR מדומה (ללא API)',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    const mode = documentKind === 'scan' ? 'mock OCR' : documentKind;
    return {
      phase: 'ingest',
      providerId: 'nexestate-mock-ocr',
      documentKind,
      messageHe: `קליטה: ${mode} · ${fileName}`,
    };
  },
  async runExtractStub({ fileName, fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-mock-ocr',
      fixtureId,
      messageHe: fixtureId ? `מיפוי ${fixtureId}` : `ללא פיקסציה: ${fileName}`,
    };
  },
};

export const AI_LEASE_LOCAL_PROCESSING_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-local-extract',
  displayNameHe: 'חילוץ מקומי (PDF/DOCX/OCR)',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    return {
      phase: 'ingest',
      providerId: 'nexestate-local-extract',
      documentKind,
      messageHe: `קליטה מקומית לקובץ ${fileName} (${documentKind})`,
    };
  },
  async runExtractStub({ fileName, fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-local-extract',
      fixtureId,
      messageHe: `חילוץ מקומי ללא ספק AI: ${fileName}`,
    };
  },
};

export const AI_LEASE_PROCESSING_PROVIDERS = [
  AI_LEASE_STUB_PROCESSING_PROVIDER,
  AI_LEASE_MOCK_OCR_PROVIDER,
  AI_LEASE_LOCAL_PROCESSING_PROVIDER,
] as const;

export function getAiLeaseProcessingProvider(id: string): AiLeaseProcessingProvider {
  const found = AI_LEASE_PROCESSING_PROVIDERS.find((p) => p.id === id);
  return found ?? AI_LEASE_STUB_PROCESSING_PROVIDER;
}

export function resolveProcessingProviderIdForFileName(fileName: string): string {
  if (resolveSyntheticFixtureId(fileName)) return AI_LEASE_STUB_PROCESSING_PROVIDER.id;
  if (inferUploadDocumentKind(fileName) === 'json') return AI_LEASE_STUB_PROCESSING_PROVIDER.id;
  return AI_LEASE_LOCAL_PROCESSING_PROVIDER.id;
}

export function providerSupportsDocumentKind(
  provider: AiLeaseProcessingProvider,
  kind: AiLeaseUploadDocumentKind,
): boolean {
  return provider.supportedKinds.includes(kind);
}
