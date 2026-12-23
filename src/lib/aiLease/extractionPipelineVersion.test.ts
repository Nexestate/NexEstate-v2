import { describe, expect, it } from 'vitest';
import {
  LEASE_EXTRACTION_PIPELINE_VERSION,
  applyPipelineVersionUpgrade,
  extractionPipelineVersionOf,
  stampExtractionPipelineVersion,
} from './extractionPipelineVersion';
import type { AiLeaseQueueItem } from './mockProcessingPipeline';
import type { AiLeaseExtraction } from './types';

function minimalExtraction(overrides?: Partial<AiLeaseExtraction>): AiLeaseExtraction {
  return {
    fixture_id: 'x',
    synthetic: false,
    document_meta: {
      title: 'חוזה',
      language: 'he',
      page_count: 1,
      stand_in_file: '',
    },
    tenant_hint: { display_name: 'לא זוהה שם שוכר' },
    fields: {},
    ...overrides,
  };
}

function minimalItem(extraction: AiLeaseExtraction, text: string): AiLeaseQueueItem {
  return {
    id: 'q1',
    uploadFileName: 'lease.pdf',
    uploadedAt: Date.now(),
    status: 'ready',
    progress: 100,
    extraction,
    documentText: text,
    versionMeta: { document_role: 'primary', revision: 1, parent_queue_item_id: null, label: 'lease.pdf' },
    documentKind: 'pdf',
    processingProviderId: 'local',
  };
}

describe('extractionPipelineVersion', () => {
  it('stamps current version on new extractions', () => {
    const stamped = stampExtractionPipelineVersion(minimalExtraction());
    expect(extractionPipelineVersionOf(stamped)).toBe(LEASE_EXTRACTION_PIPELINE_VERSION);
  });

  it('re-parses stale queue items from stored OCR text', () => {
    const text = '--- עמוד 1 ---\nגוש 19159 חלקה 12\nדמי שכירות 22 ש"ח למ"ר\nשטח נטו 190 מ"ר';
    const stale = minimalExtraction({
      document_meta: { title: 'x', language: 'he', page_count: 1, stand_in_file: '', extraction_pipeline_version: 1 },
    });
    const { item, upgraded } = applyPipelineVersionUpgrade(minimalItem(stale, text));
    expect(upgraded).toBe(true);
    expect(extractionPipelineVersionOf(item.extraction)).toBe(LEASE_EXTRACTION_PIPELINE_VERSION);
    expect(item.extraction?.fields.cadastral_gush?.value).toBe('19159');
    expect(item.extraction?.fields.cadastral_plots?.value).toContain('12');
    expect(String(item.extraction?.fields.addenda_notes?.value ?? '')).not.toMatch(/גוש 19159/);
    expect(String(item.extraction?.fields.rent_schedule?.value ?? '')).not.toMatch(/גוש 19159/);
    expect(item.pipelineUpgradeVersion).toBe(LEASE_EXTRACTION_PIPELINE_VERSION);
    const again = applyPipelineVersionUpgrade(item);
    expect(again.upgraded).toBe(false);
  });
});