import { Check, ChevronsUpDown } from "lucide-react";
import type { ReactNode } from "react";
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  type Key,
} from "react-aria-components";

export interface SelectOption {
  value: string;
  label: string;
  /** Optional leading visual, e.g. a status dot or avatar. */
  icon?: ReactNode;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  size?: "md" | "sm";
  className?: string;
  id?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

// React Aria keys can't be empty strings, but "" is our "no value / any" option.
const EMPTY = "__empty__";
const toKey = (v: string) => (v === "" ? EMPTY : v);
const fromKey = (k: Key | null) => (k === null || k === EMPTY ? "" : String(k));

/**
 * Accessible custom select (React Aria): keyboard navigation, typeahead, and screen-reader
 * semantics without the browser's native dropdown.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder = "Select",
  invalid,
  disabled,
  size = "md",
  className = "",
  id,
  onBlur,
  ...aria
}: SelectProps) {
  return (
    <AriaSelect
      id={id}
      value={toKey(value)}
      onChange={(key) => onChange(fromKey(key as Key | null))}
      isDisabled={disabled}
      isInvalid={invalid}
      placeholder={placeholder}
      onBlur={onBlur}
      className={`ui-select ui-select-${size} ${className}`}
      {...aria}
    >
      <Button className="ui-select-trigger">
        <SelectValue<SelectOption> className="ui-select-value">
          {({ selectedItem, isPlaceholder, defaultChildren }) =>
            isPlaceholder || !selectedItem ? (
              defaultChildren
            ) : (
              <>
                {selectedItem.icon}
                <span>{selectedItem.label}</span>
              </>
            )
          }
        </SelectValue>
        <ChevronsUpDown size={13} aria-hidden className="ui-select-chevron" />
      </Button>
      <Popover className="ui-popover" offset={6}>
        <ListBox<SelectOption> className="ui-listbox" items={options.map((o) => ({ ...o, id: toKey(o.value) }))}>
          {(option) => (
            <ListBoxItem id={toKey(option.value)} textValue={option.label} className="ui-option">
              {({ isSelected }) => (
                <>
                  {/* macOS menus mark the chosen item with a check on the left */}
                  <span className="ui-option-check">{isSelected && <Check size={13} strokeWidth={2.5} aria-hidden />}</span>
                  {option.icon}
                  <span className="ui-option-label">{option.label}</span>
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
