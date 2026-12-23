import { describe, expect, it } from 'vitest';
import { pickDateFromFileName, pickLeaseEndDate, pickLeaseStartDate, pickSignatureDate } from './leaseDateHe';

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

  it('derives the first-year start from a second-year clause and marks it derived', () => {
    const start = pickLeaseStartDate('דמי השכירות יועלו מהשנה השנייה, דהינו מיום 01/07/2022 ועד 30/06/2023.');
    expect(start.iso).toBe('2021-07-01');
    expect(start.derived).toBe(true);
    expect(start.confidence).toBeLessThanOrEqual(0.6);
  });

  it('prefers an explicit start over a derived one', () => {
    const start = pickLeaseStartDate('תחילת השכירות: 01/07/2021\nמהשנה השנייה מיום 01/07/2022 יועלו דמי השכירות');
    expect(start.iso).toBe('2021-07-01');
    expect(start.derived).toBeUndefined();
  });

  it('reads composed signature date from header', () => {
    const sig = pickSignatureDate(commercialSnippet);
    expect(sig.iso).toBe('2021-05-09');
  });

  it('reads extension start and end dates', () => {
    const text = 'תחילת ההארכה: 01.03.2027\nסיום ההארכה: 28.02.2028';
    expect(pickLeaseStartDate(text).iso).toBe('2027-03-01');
    expect(pickLeaseEndDate(text).iso).toBe('2028-02-28');
  });

  it('reads lease end from Hebrew range', () => {
    const end = pickLeaseEndDate(
      'תקופת השכירות החל מיום 01/03/2026 ועד יום 28/02/2027',
    );
    expect(end.iso).toBe('2027-02-28');
  });

  it('reads date hint from filename without hardcoding parties', () => {
    const hint = pickDateFromFileName('הסכם שכירות 9.5.2021.pdf');
    expect(hint.iso).toBe('2021-05-09');
  });
});