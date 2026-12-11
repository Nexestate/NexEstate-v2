type ValidatableElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function hebrewValidityMessage(el: ValidatableElement): string {
  const v = el.validity;
  if (v.valid) return '';
  if (v.valueMissing) {
    if (el instanceof HTMLSelectElement) return 'יש לבחור אפשרות מהרשימה';
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return 'יש לסמן שדה זה';
    if (el instanceof HTMLInputElement && el.type === 'file') return 'יש לבחור קובץ';
    return 'יש למלא שדה זה';
  }
  if (v.typeMismatch) {
    if (el.type === 'email') return 'כתובת האימייל אינה תקינה';
    if (el.type === 'url') return 'כתובת האתר אינה תקינה';
    return 'הערך אינו בפורמט הנדרש';
  }
  if (v.tooShort && 'minLength' in el) return `יש להזין לפחות ${el.minLength} תווים`;
  if (v.tooLong && 'maxLength' in el) return `ניתן להזין עד ${el.maxLength} תווים`;
  if (v.rangeUnderflow && 'min' in el) return `הערך המינימלי הוא ${el.min}`;
  if (v.rangeOverflow && 'max' in el) return `הערך המקסימלי הוא ${el.max}`;
  if (v.stepMismatch) return 'הערך אינו תקין';
  if (v.badInput) return 'יש להזין ערך תקין';
  if (v.patternMismatch) return el.title || 'הערך אינו בפורמט הנדרש';
  return 'הערך אינו תקין';
}

function isValidatable(t: EventTarget | null): t is ValidatableElement {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
}

/**
 * Native constraint-validation bubbles are rendered in the browser's UI language, not the page
 * language, so a Russian-locale device shows Russian on Hebrew forms. Supply Hebrew messages
 * globally; app-level custom validity set elsewhere is preserved.
 */
export function installHebrewFormValidity(doc: Document = document): () => void {
  const ours = new WeakSet<Element>();

  const onInvalid = (e: Event) => {
    const el = e.target;
    if (!isValidatable(el)) return;
    if (el.validity.customError && !ours.has(el)) return;
    el.setCustomValidity('');
    const msg = hebrewValidityMessage(el);
    if (msg) {
      el.setCustomValidity(msg);
      ours.add(el);
    }
  };

  const onEdit = (e: Event) => {
    const el = e.target;
    if (!isValidatable(el) || !ours.has(el)) return;
    el.setCustomValidity('');
    ours.delete(el);
  };

  doc.addEventListener('invalid', onInvalid, true);
  doc.addEventListener('input', onEdit, true);
  doc.addEventListener('change', onEdit, true);
  return () => {
    doc.removeEventListener('invalid', onInvalid, true);
    doc.removeEventListener('input', onEdit, true);
    doc.removeEventListener('change', onEdit, true);
  };
}
