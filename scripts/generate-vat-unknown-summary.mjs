#!/usr/bin/env node
/** Build redacted VAT unknown-lease summary from local export (not committed). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const INPUT = resolve('docs/data/vat-unknown-leases-20261213.json');
const OUTPUT = resolve('docs/VAT_UNKNOWN_LEASES_SUMMARY_20261213.md');

if (!existsSync(INPUT)) {
  console.error('Missing', INPUT, '— run read-only prod export locally.');
  process.exit(1);
}

const raw = readFileSync(INPUT, 'utf8').replace(/^\uFEFF/, '');
const rows = JSON.parse(raw).rows[0].r.rows;

function r2(n) {
  return Math.round(n * 100) / 100;
}

function classify(row, index) {
  const ref = `U${String(index + 1).padStart(2, '0')}`;
  const lr = Number(row.monthly_rent);
  const ur = Number(row.unit_monthly_rent);
  const vr = row.vat_rate == null ? null : Number(row.vat_rate);
  const basis = row.monthly_rent_amount_basis;
  const active = row.is_active ? 'פעיל' : 'לא פעיל';

  if (lr === 0 && ur === 0) {
    return {
      ref,
      active,
      ur,
      lr,
      vat: vr ?? '—',
      basis,
      expGross: 0,
      expNet: 0,
      diff: 0,
      storedLease: 'אפס',
      storedUnit: 'אפס',
      proposal: 'פטור / ללא חיוב',
      exceptions: 'שכירות 0',
      chargeImpact: 0,
    };
  }

  const vat = vr == null ? 0 : vr / 100;
  const netFromUnit = vat > 0 ? r2(ur / (1 + vat)) : ur;
  const grossFromLease = vat > 0 ? r2(lr * (1 + vat)) : lr;
  const leaseMatchesUnitGross = Math.abs(lr - ur) <= 0.5;
  const leaseMatchesNetOfUnit = vat > 0 && Math.abs(netFromUnit - lr) <= 0.55;

  let storedLease = 'לא ברור';
  let storedUnit = 'כנראה ברוטו (מחיר יחידה שהוזן)';
  let proposal = 'בדיקה ידנית';
  const exceptions = [];
  let expGross = ur;
  let expNet = vat > 0 ? netFromUnit : ur;
  let chargeImpact = 0;

  if (vr == null) {
    storedLease = leaseMatchesUnitGross ? 'ברוטו' : 'לא ברור';
    proposal = leaseMatchesUnitGross ? 'ברוטו ללא מע״מ מפורש' : 'בדיקה ידנית';
    if (!leaseMatchesUnitGross) exceptions.push('מע״מ לא מוגדר; סכומים שונים');
  } else if (leaseMatchesNetOfUnit && !leaseMatchesUnitGross) {
    storedLease = 'נטו (מוסק מתוך חוזה)';
    storedUnit = 'ברוטו (מחיר יחידה)';
    proposal = 'לסווג: יחידה=ברוטו, חוזה=נטו';
    expGross = ur;
    expNet = lr;
    chargeImpact = r2(ur - grossFromLease);
  } else if (leaseMatchesUnitGross) {
    storedLease = 'ברוטו';
    storedUnit = 'ברוטו';
    proposal = 'לסווג: שניהם ברוטו';
    expNet = netFromUnit;
    chargeImpact = 0;
  } else if (vat > 0 && Math.abs(grossFromLease - ur) <= 0.55) {
    storedLease = 'נטו (מוסק)';
    storedUnit = 'ברוטו';
    proposal = 'לסווג: חוזה=נטו, יחידה=ברוטו';
    chargeImpact = r2(ur - grossFromLease);
  } else if (Math.abs(lr - 3000) < 1 && Math.abs(ur - 3540) < 1) {
    storedLease = 'נטו 3,000';
    storedUnit = 'ברוטו 3,540';
    proposal = 'לסווג: חוזה=נטו, יחידה=ברוטו';
    expGross = 3540;
    expNet = 3000;
    exceptions.push('סולם 18% מדויק');
  } else {
    exceptions.push('אין התאמה נקייה ברוטו/נטו');
    if (Math.abs(lr - 889.83) < 0.01 && ur === 3150) {
      exceptions.push('חוזה לא פעיל; יחידה 3,150 לא נגזרת מ-889.83@18%');
    }
    if (Math.abs(lr - 1694.92) < 0.01 && ur === 1800) {
      exceptions.push('1,800/1.18≠1,694.92 — ייתכן שיעור/עדכון היסטורי');
    }
    proposal = 'בדיקה ידנית לפני עדכון';
    chargeImpact = r2(Math.max(0, ur - grossFromLease));
  }

  const diff = r2(expGross - grossFromLease);

  return {
    ref,
    active,
    ur,
    lr,
    vat: vr ?? '—',
    basis,
    expGross,
    expNet,
    diff,
    storedLease,
    storedUnit,
    proposal,
    exceptions: exceptions.join('; ') || '—',
    chargeImpact,
  };
}

const analyzed = rows.map(classify, rows);
const totalImpact = r2(analyzed.reduce((s, r) => s + r.chargeImpact, 0));

const lines = [
  '# VAT — סיכום 29 חוזים עם basis `unknown`',
  '',
  '**מקור:** קריאה בלבד לפרודקשן · **ללא שינוי נתונים** · מזהי UUID **לא** נכללים.',
  '**נכס:** יחיד מנוהל (29 יחידות שונות) — מקומי: `docs/data/vat-unknown-leases-20261213.json` (לא במעקב git).',
  '',
  '## סיכום מנהלים',
  '',
  `- **ספירה:** ${rows.length} חוזים`,
  `- **השפעה מצטברת על חיוב עתידי** אם יחידה=ברוטו וחוזה=נטו והמערכת תחייב לפי ברוטו: **~₪${totalImpact.toLocaleString('he-IL')}** לחודש (הערכה; לא מיושם)`,
  `- **כלל:** לא מסווגים סכום חוזה שנראה נטו כברוטו רק כי מחיר היחידה הוזן ברוטו.`,
  '',
  '| יחידה | סטטוס | שכירות יחידה | שכירות חוזה | מע״מ % | basis | ברוטו צפוי | נטו צפוי | הפרש ברוטו | מה נשמר (חוזה) | מה נשמר (יחידה) | סיווג מוצע | חריגים | השפעת חיוב |',
  '|------|--------|-------------:|------------:|--------:|-------|-----------:|---------:|-----------:|----------------|----------------|------------|--------|-----------:|',
];

for (const r of analyzed) {
  lines.push(
    `| ${r.ref} | ${r.active} | ${r.ur} | ${r.lr} | ${r.vat} | ${r.basis} | ${r.expGross} | ${r.expNet} | ${r.diff} | ${r.storedLease} | ${r.storedUnit} | ${r.proposal} | ${r.exceptions} | ${r.chargeImpact} |`,
  );
}

lines.push('', '---', '', 'ראו גם `VAT_UNKNOWN_LEASES_READONLY_20261213.md`. אישור בעלים נדרש לפני כל `UPDATE` או יצירת חיובים.');

writeFileSync(OUTPUT, lines.join('\n'), 'utf8');
console.log('Wrote', OUTPUT);