import React from 'react';

interface RupeeInputProps {
  paise: number;
  onChangePaise: (nextPaise: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

export const RupeeInput: React.FC<RupeeInputProps> = ({
  paise,
  onChangePaise,
  disabled = false,
  placeholder = '0.00',
  className = '',
}) => {
  const [focused, setFocused] = React.useState(false);
  const [text, setText] = React.useState(() => (paise / 100).toFixed(2));

  React.useEffect(() => {
    if (!focused) {
      setText((paise / 100).toFixed(2));
    }
  }, [paise, focused]);

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = Number(text);
        const valid = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        const nextPaise = Math.round(valid * 100);
        onChangePaise(nextPaise);
        setText((nextPaise / 100).toFixed(2));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (!/^\d*\.?\d{0,2}$/.test(raw) && raw !== '') return;
        setText(raw);
        if (raw !== '' && raw !== '.') {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) {
            onChangePaise(Math.max(0, Math.round(parsed * 100)));
          }
        }
      }}
      className={className}
    />
  );
};
