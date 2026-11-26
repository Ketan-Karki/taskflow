import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useId, type ReactNode } from "react";

import { ToggleGroup, ToggleGroupItem } from "@/components/shadcn/toggle-group";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Show only the icon; the label becomes the accessible name and tooltip. */
  iconOnly?: boolean;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  "aria-label": string;
  size?: "sm" | "md";
  tone?: "default" | "sidebar";
  className?: string;
}

/**
 * Segmented toggle built on shadcn's ToggleGroup (radio-group semantics, arrow
 * keys). The selected pill is a single shared-layout element that slides
 * between options with a critically damped spring.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  tone = "default",
  className,
  ...aria
}: SegmentedControlProps<T>) {
  const layoutId = useId();
  const reduceMotion = useReducedMotion();

  return (
    <LayoutGroup id={layoutId}>
      <ToggleGroup
        type="single"
        value={value}
        // Radix lets a single group deselect; a segmented control always has a value.
        onValueChange={(next) => next && onChange(next as T)}
        className={cn("seg", `seg-${size}`, `seg-${tone}`, className)}
        aria-label={aria["aria-label"]}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              aria-label={option.label}
              title={option.iconOnly ? option.label : undefined}
              className="seg-item"
            >
              {selected && (
                <motion.span
                  layoutId="seg-indicator"
                  className="seg-indicator"
                  transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.32 }}
                  aria-hidden
                />
              )}
              <span className="seg-content">
                {option.icon}
                {!option.iconOnly && option.label}
              </span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </LayoutGroup>
  );
}
