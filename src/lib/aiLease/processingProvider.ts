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
  displayNameHe: 'מסמך דוגמה מקומי',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    const scanNote = documentKind === 'scan' ? ' — קריאת סריקה לדוגמה' : '';
    return {
      phase: 'ingest',
      providerId: 'nexestate-synthetic-stub',
      documentKind,
      messageHe: `נקלט מסמך דוגמה: ${fileName}${scanNote}`,
    };
  },
  async runExtractStub({ fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-synthetic-stub',
      fixtureId,
      messageHe: fixtureId ? 'נקראו פרטים ממסמך הדוגמה' : 'נקראו פרטים מקובץ מקומי',
    };
  },
};

export const AI_LEASE_MOCK_OCR_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-mock-ocr',
  displayNameHe: 'קריאת מסמך לדוגמה',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    const mode = documentKind === 'scan' ? 'קריאת סריקה לדוגמה' : 'קריאת מסמך לדוגמה';
    return {
      phase: 'ingest',
      providerId: 'nexestate-mock-ocr',
      documentKind,
      messageHe: `${mode}: ${fileName}`,
    };
  },
  async runExtractStub({ fileName, fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-mock-ocr',
      fixtureId,
      messageHe: fixtureId ? 'הותאמו פרטים ממסמך הדוגמה' : `לא נמצאה דוגמה מוכנה: ${fileName}`,
    };
  },
};

export const AI_LEASE_LOCAL_PROCESSING_PROVIDER: AiLeaseProcessingProvider = {
  id: 'nexestate-local-extract',
  displayNameHe: 'קריאת מסמך במכשיר',
  supportedKinds: ['pdf', 'docx', 'scan', 'json'],
  async runIngestStub({ fileName, documentKind }) {
    await microDelay();
    return {
      phase: 'ingest',
      providerId: 'nexestate-local-extract',
      documentKind,
      messageHe: `המסמך נקלט לקריאה במכשיר: ${fileName}`,
    };
  },
  async runExtractStub({ fileName, fixtureId }) {
    await microDelay();
    return {
      phase: 'extract',
      providerId: 'nexestate-local-extract',
      fixtureId,
      messageHe: `סריקת המסמך הסתיימה במכשיר, בלי שליחה החוצה: ${fileName}`,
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
