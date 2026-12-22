import { parseLeaseTextToExtraction } from '../parseLeaseTextToExtraction';
import type {
  DocumentUnderstandingInput,
  DocumentUnderstandingProvider,
  DocumentUnderstandingResult,
  FieldSource,
} from './types';

function collectSources(extraction: DocumentUnderstandingResult['extraction']): FieldSource[] {
  const sources: FieldSource[] = [];
  for (const [key, field] of Object.entries(extraction.fields)) {
    if (!field || typeof field !== 'object' || !('value' in field)) continue;
    const provenance = field as { source_page?: number; source_snippet?: string };
    sources.push({
      field: `fields.${key}`,
      page: provenance.source_page ?? null,
      snippet: provenance.source_snippet ?? null,
      providerId: 'local-heuristic',
    });
  }
  return sources;
}

export const localHeuristicProvider: DocumentUnderstandingProvider = {
  id: 'local-heuristic',
  displayNameHe: 'קריאה מקומית במכשיר',
  requiresNetwork: false,
  understand(input: DocumentUnderstandingInput): DocumentUnderstandingResult {
    const extraction = parseLeaseTextToExtraction({
      fileName: input.fileName,
      text: input.text,
      pageCount: input.pageCount,
    });
    return {
      providerId: 'local-heuristic',
      extraction,
      sources: collectSources(extraction),
      inventedFieldKeys: [],
    };
  },
};
