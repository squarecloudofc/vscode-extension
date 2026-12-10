import type {
  ComponentChildren,
  InputHTMLAttributes,
  LooseInputHTMLAttributes,
  LooseSelectHTMLAttributes,
  SelectHTMLAttributes,
} from "preact";

import type { IconName } from "../icons";
import { cx } from "../lib/cx";
import { Icon } from "./icon";

// Preact 11 types <input> and <select> as unions keyed on `type` and `role`.
// The wrappers take the loose shape and hand it to the element as is.
export type InputProps = Omit<
  LooseInputHTMLAttributes<HTMLInputElement>,
  "icon"
> & {
  /** Leading icon, e.g. magnifying-glass for a filter. */
  icon?: IconName;
  invalid?: boolean;
  /** Trailing content inside the field (a unit, an IconButton). */
  end?: ComponentChildren;
};

/** A 36 px text field; the ring sits on the frame, not the input. */
export function Input({
  icon,
  invalid,
  end,
  class: className,
  ...rest
}: InputProps) {
  return (
    <label
      class={cx("field", className as string)}
      data-invalid={invalid ? "" : undefined}
    >
      {icon ? <Icon name={icon} /> : null}
      <input
        {...(rest as InputHTMLAttributes<HTMLInputElement>)}
        aria-invalid={invalid || undefined}
      />
      {end}
    </label>
  );
}

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<
  LooseSelectHTMLAttributes<HTMLSelectElement>,
  "value"
> & {
  options: readonly SelectOption[];
  value?: string;
};

/** The native select (keyboard and screen readers built in), in the site's frame. */
export function Select({ options, class: className, ...rest }: SelectProps) {
  return (
    <span class={cx("select", className as string)}>
      <select {...(rest as SelectHTMLAttributes<HTMLSelectElement>)}>
        {options.map((option) => (
          <option
            disabled={option.disabled}
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="caret-down" />
    </span>
  );
}
