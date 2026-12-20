import { describe, expect, it } from 'vitest';
import { pickLeaseStartDate, pickSignatureDate } from './leaseDateHe';

const commercialSnippet = `
שנערך ונחתם בכרמיאל ביום 9 בחודש 5 בשנת 2021
בין שקטל השקעות נדל"ן 2012 בע"מ ח.פ. 514834472
ובין: ד.ט. אמרטק אלקטרוניקה בע"מ ח.פ. 516136066
שנת השכירות הראשונה מתחילה ב 01.07.2021
מהשנה השנייה מיום 01.07.2022 יועלו דמי השכירות
`;

describe('leaseDateHe commercial patterns', () => {
  it('prefers first-year lease start over second-year escalation date', () => {
    const start = pickLeaseStartDate(commercialSnippet);
    expect(start.iso).toBe('2021-07-01');
  });

  it('reads composed signature date from header', () => {
    const sig = pickSignatureDate(commercialSnippet);
    expect(sig.iso).toBe('2021-05-09');
  });
});