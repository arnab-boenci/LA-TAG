import { LABEL_SIZE_GROUPS, PDF_LABEL_SIZES } from '../utils/labelSizes';

interface PdfSizeSelectProps {
  value: string;
  onChange: (nextId: string) => void;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

export function PdfSizeSelect({
  value,
  onChange,
  id,
  ariaLabel = 'Select PDF label size',
  className = '',
}: PdfSizeSelectProps) {
  return (
    <select
      id={id}
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={`min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111] focus:border-[#111111] cursor-pointer ${className}`}
    >
      {LABEL_SIZE_GROUPS.map((group) => {
        const items = PDF_LABEL_SIZES.filter((opt) => opt.group === group);
        return (
          <optgroup key={group} label={group}>
            {items.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}
