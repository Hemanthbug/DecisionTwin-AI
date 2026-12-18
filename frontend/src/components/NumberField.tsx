export default function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {

  return (
    <label className="number-field">
      <span>{label}</span>

      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        min={min}
        max={max}
        step={step}
        onChange={event => {
          onChange(
            event.target.value === ""
              ? NaN
              : event.target.valueAsNumber
          );
        }}
      />
    </label>
  );
}
