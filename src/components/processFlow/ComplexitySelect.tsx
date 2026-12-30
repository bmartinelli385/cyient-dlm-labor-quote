import { COMPLEXITY_LABELS } from '../../data/defaultStandards';
import type { ComplexityLevel } from '../../types/quote';

export function ComplexitySelect({
  value,
  onChange,
}: {
  value: ComplexityLevel;
  onChange: (v: ComplexityLevel) => void;
}) {
  return (
    <select
      className="cyient-input text-xs"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) as ComplexityLevel)}
    >
      {([1, 2, 3, 4, 5] as ComplexityLevel[]).map((lvl) => (
        <option key={lvl} value={lvl}>
          {COMPLEXITY_LABELS[lvl]}
        </option>
      ))}
    </select>
  );
}
