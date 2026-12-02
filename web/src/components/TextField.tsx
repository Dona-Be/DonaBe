import { useId, type ComponentProps, type ReactNode } from "react";

interface TextFieldProps extends Omit<ComponentProps<"input">, "className" | "id"> {
  label: string;
  optional?: boolean;
  hint?: string;
  children?: ReactNode;
}

const INPUT_CLASS =
  "h-14 w-full rounded-lg border border-slate-500 pl-4 focus:border-sky-700 focus:outline-1 " +
  "focus:outline-sky-700";

export function TextField({
  label,
  optional,
  hint,
  children,
  ...inputProps
}: Readonly<TextFieldProps>) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-bold">
        {label}
        {optional && <span className="font-normal"> (opcional)</span>}
      </label>
      <div className="relative">
        <input
          required={!optional}
          {...inputProps}
          id={id}
          aria-describedby={hint ? hintId : undefined}
          className={`${INPUT_CLASS} ${children ? "pr-14" : "pr-4"}`}
        />
        {children}
      </div>
      {hint && (
        <p id={hintId} className="mt-2 text-slate-600">
          {hint}
        </p>
      )}
    </div>
  );
}
