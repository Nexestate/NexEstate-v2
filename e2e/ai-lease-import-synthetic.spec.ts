import { test, expect } from '@playwright/test';
import { seedDemoSession } from './helpers';

test.describe('AI lease import (synthetic DEV)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test('broker can process synthetic fixture through mock OCR queue', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/broker/lease-import');
    await expect(page.getByRole('heading', { name: 'ייבוא חוזה' })).toBeVisible();
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();

    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });

    await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('פרטי הקריאה')).toBeVisible();
    await expect(page.getByText('מוכן לבדיקה')).toHaveCount(0);
    await expect(page.getByTestId('lease-match-step').getByRole('heading', { name: 'פרטי השוכר' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'נתונים מרכזיים מהחוזה' })).toBeVisible();

    await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await expect(page.getByRole('button', { name: /דורשים החלטה/ })).toBeVisible();
    const gate = page.getByTestId('review-continue-gate');
    const cont = gate.getByRole('button', { name: 'המשך לאישור' });
    if (await cont.isDisabled()) {
      await expect(gate.getByText(/כדי להמשיך, יש להשלים עוד/)).toBeVisible();
      await gate.getByRole('button', { name: 'מעבר לנתון הבא לבדיקה' }).click();
      await expect(page.locator('[id^="review-item-"] :focus')).toHaveCount(1);
    }
    await page.getByText('כל פרטי החוזה', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'ממוקד' })).toBeVisible();
    await page.getByRole('button', { name: 'חזרה' }).click();
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible();

    await page.getByRole('button', { name: 'התחלת ייבוא חדש' }).click();
    await page.getByRole('button', { name: 'אישור', exact: true }).click();
    await expect(page.getByText('העלו חוזה אחד')).toBeVisible();
    await expect(page.getByRole('button', { name: /1\.\s*העלאת חוזה/ })).toBeVisible();
    await expect(page.getByText('טיוטות קודמות')).toBeVisible();
    await expect(page.getByText('synthetic-lease-office-tlv-001.pdf').first()).toBeVisible();
  });

  test('saving edited raw text re-runs extraction without full rescan', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/broker/lease-import');
    await page.getByLabel('בחירת קובץ').setInputFiles({
      name: 'synthetic-lease-office-tlv-001.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
    });
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('button', { name: 'סריקה משופרת' })).toHaveCount(0);

    await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await page.getByText('שינוי שוכר / נכס / יחידה · טקסט גולמי').click();
    await page.getByRole('button', { name: /הצגת הטקסט/ }).click();
    const area = page.getByLabel('טקסט שזוהה בעמוד');
    await area.waitFor({ state: 'visible' });
    const appended = '\nהשוכר: חברת בדיקת טקסט בע״מ ח.פ. 123456789';
    await area.fill((await area.inputValue()) + appended);
    await page.getByRole('button', { name: 'שמירת תיקון הטקסט' }).click();
    await expect(page.getByText('חברת בדיקת טקסט בע"מ').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /דורשים החלטה/ })).toBeVisible();
    await page.getByText('כל פרטי החוזה', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'ממוקד' })).toBeVisible();
  });

  test('blocks empty future steps and offers recovery for a broken draft', async ({ page }) => {
    await page.goto('/broker/lease-import');
    await page.evaluate(() => {
      const item = {
        id: 'broken-draft-1',
        uploadFileName: 'הסכם-ישן.pdf',
        uploadedAt: Date.now(),
        status: 'ready',
        progress: 100,
        versionMeta: { document_role: 'primary', revision: 1, label: 'primary' },
        documentKind: 'pdf',
        processingProviderId: 'local',
        storageStatus: 'failed',
        storageMessageHe: 'שמירת המסמך נכשלה. ניתן לנסות שוב.',
        extraction: {
          schema_version: 1,
          synthetic: false,
          fixture_id: null,
          document_meta: { title: 'x', language: 'he', page_count: 1, stand_in_file: '' },
          tenant_hint: { display_name: 'לא זוהה שם שוכר' },
          fields: {},
        },
      };
      localStorage.setItem('nexestate-ai-lease-queue-meta:demo-user-qa', JSON.stringify([item]));
    });
    await page.reload();
    await expect(page.getByText('יש טיוטת ייבוא שלא הושלמה')).toBeVisible();
    await page.getByRole('button', { name: 'המשך טיפול' }).click();
    await expect(page.getByText('לא זוהו מספיק פרטים').first()).toBeVisible();
    await expect(page.getByText('העלו חוזה אחד')).toHaveCount(0);
    await page.getByRole('button', { name: /3\.\s*בדיקת נתונים/ }).click();
    await expect(
      page.getByText(/אין עדיין נתונים תקינים לבדיקה|אי אפשר לעבור לשלב זה|אי אפשר להמשיך בלי הקובץ המקורי/),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'המשך לבדיקת הנתונים' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'חזרה' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'סריקה משופרת' }).first()).toBeVisible();
  });
});