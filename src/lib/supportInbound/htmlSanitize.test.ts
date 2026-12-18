import { describe, expect, it } from 'vitest';
import { sanitizeInboundBody, stripDangerousInboundHtml } from './htmlSanitize';

describe('htmlSanitize', () => {
  it('strips script tags and event handlers', () => {
    const body = sanitizeInboundBody({
      html: '<p>hi</p><script>alert(1)</script><a href="#" onclick="alert(1)">x</a>',
    });
    expect(body.stripped).toBe(true);
    expect(body.bodyHtml).toBeNull();
    expect(body.bodyText).not.toMatch(/script|onclick|alert/i);
    expect(body.bodyText).toMatch(/hi/);
  });

  it('removes iframe/style and javascript: URLs', () => {
    const { safeHtml, stripped } = stripDangerousInboundHtml(
      '<iframe src="evil"></iframe><style>body{}</style><a href="javascript:alert(1)">x</a>',
    );
    expect(stripped).toBe(true);
    expect(safeHtml).not.toMatch(/iframe|style|javascript:/i);
  });

  it('prefers explicit plain text while stripping dangerous html', () => {
    const body = sanitizeInboundBody({
      text: ' plain fallback ',
      html: '<script>x</script><p>html copy</p>',
    });
    expect(body.bodyText).toBe('plain fallback');
    expect(body.stripped).toBe(true);
    expect(body.bodyHtml).toBeNull();
  });
});
