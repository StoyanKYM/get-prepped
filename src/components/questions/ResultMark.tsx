import { Check, X } from 'lucide-react';

/** ✓ / ✕ feedback marker: colour is always paired with an icon and text (spec section 5). */
export function ResultMark({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-sm font-medium ${ok ? 'text-correct' : 'text-incorrect'}`}>
      {ok ? <Check aria-hidden="true" size={16} strokeWidth={2} /> : <X aria-hidden="true" size={16} strokeWidth={2} />}
      <span className="sr-only">{ok ? 'Correct' : 'Incorrect'}</span>
      {label && <span>{label}</span>}
    </span>
  );
}
