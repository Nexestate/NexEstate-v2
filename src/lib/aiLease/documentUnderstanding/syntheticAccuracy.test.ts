import { describe, expect, it } from 'vitest';
import { measureSyntheticAccuracy } from './measureSyntheticAccuracy';

describe('synthetic lease accuracy matrix', () => {
  it('scores present fields, keeps parties apart, and never invents missing critical values', () => {
    const report = measureSyntheticAccuracy();
    const failures = report.documents
      .filter((row) => row.missing.length || row.wrongValues.length || row.invented.length || row.kindOk === false)
      .map(
        (row) =>
          `${row.name}: wrong=${row.wrongValues.join(',') || '-'} missing=${row.missing.join(',') || '-'} invented=${row.invented.join(',') || '-'} kind=${row.kind}`,
      );

    expect(report.documentCount).toBeGreaterThanOrEqual(9);
    expect(report.elapsedMs).toBeLessThan(2000);
    expect(report.accuracy, failures.join(' | ')).toBeGreaterThanOrEqual(0.95);
    expect(failures).toEqual([]);
  });
});
