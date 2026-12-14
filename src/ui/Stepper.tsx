import { Button } from "./Button";

type Props = {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  /** Read out, and shown beside it. */
  label: string;
  /** Called when a person (not the film) touches it. */
  onTouch?: () => void;
};

/** − value +, one whole step at a time. Buttons blur after a click, so the film's keys keep working. */
export function Stepper({ value, onChange, min, max, label, onTouch }: Props) {
  const go = (d: number) => {
    onTouch?.();
    onChange(Math.max(min, Math.min(max, value + d)));
  };
  return (
    <span className="stepper" role="group" aria-label={label}>
      <Button plain className="stepper__btn" aria-label={`${label}: fewer`} disabled={value <= min} onClick={() => go(-1)}>
        −
      </Button>
      <span className="stepper__value mono" aria-live="polite">
        {value}
      </span>
      <Button plain className="stepper__btn" aria-label={`${label}: more`} disabled={value >= max} onClick={() => go(1)}>
        +
      </Button>
    </span>
  );
}
