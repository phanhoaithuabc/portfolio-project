import { useId, useState } from "react";
export function Field({
  label,
  value,
  onChange,
  multiline = false,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  type?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className={`editor-field ${multiline ? "field-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={5}
          required={required}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
        />
      )}
    </div>
  );
}

export function TagField({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [value, setValue] = useState(values.join(", "));
  return (
    <div className="editor-field field-wide">
      <label>
        {label}
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() =>
            onChange([
              ...new Set(
                value
                  .split(",")
                  .map((item) => item.trim())
                  .filter(Boolean),
              ),
            ])
          }
          rows={2}
        />
      </label>
    </div>
  );
}
