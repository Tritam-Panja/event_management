import { useEffect, useState } from 'react';
import { rupeesToPaise } from '@celebration/shared';
import { Input } from '@/components/ui/input';

interface RupeeInputProps {
  id?: string;
  valuePaise: number | null;
  onChangePaise: (paise: number | null) => void;
  allowEmpty?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

function paiseToEditableRupees(paise: number | null): string {
  if (paise === null || paise === undefined) return '';
  if (paise % 100 === 0) return String(paise / 100);
  return (paise / 100).toFixed(2).replace(/0$/, '');
}

export function RupeeInput({
  id,
  valuePaise,
  onChangePaise,
  allowEmpty = false,
  disabled = false,
  placeholder = '0',
}: RupeeInputProps) {
  const [text, setText] = useState<string>(() => paiseToEditableRupees(valuePaise));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setText(paiseToEditableRupees(valuePaise));
    setLocalError(null);
  }, [valuePaise]);

  const handleChange = (raw: string) => {
    setText(raw);
    const trimmed = raw.trim();

    if (trimmed === '') {
      if (allowEmpty) {
        setLocalError(null);
        onChangePaise(null);
      } else {
        setLocalError('Amount is required');
      }
      return;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setLocalError('Enter a non-negative amount with at most 2 decimals');
      return;
    }

    try {
      const paise = rupeesToPaise(trimmed);
      setLocalError(null);
      onChangePaise(paise);
    } catch {
      setLocalError('Invalid rupee amount');
    }
  };

  return (
    <div className="space-y-1">
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-2.5 text-sm text-muted-foreground">
          ₹
        </span>
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          className="pl-6"
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => handleChange(e.target.value)}
        />
      </div>
      {localError && <p className="text-xs text-destructive">{localError}</p>}
    </div>
  );
}
