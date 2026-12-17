import { describe, expect, it } from 'vitest';
import { sanitizeInboundBody } from './htmlSanitize';

describe('htmlSanitize', () => {
  it('strips script tags and event handlers', () => {
    const body = sanitizeInboundBody({
      html: '<p>hi</p><script>alert(1)</script><a href="#" onclick="alert(1)">x</a>',
    });
    expect(body.stripped).toBe(true);
    expect(body.bodyHtml).not.toMatch(/script/i);
    expect(body.bodyHtml).not.toMatch(/onclick/i);
  });
});