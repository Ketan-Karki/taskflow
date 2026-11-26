import { Monitor, Moon, Sun } from "lucide-react";

import { SegmentedControl } from "@/components/SegmentedControl";

import { useTheme, type ThemePreference } from "./ThemeProvider";

/** Appearance control. Auto follows the operating system setting. */
export function ThemeSwitcher({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedControl<ThemePreference>
      aria-label="Appearance"
      value={preference}
      onChange={setPreference}
      size={compact ? "sm" : "md"}
      className={className}
      options={[
        { value: "system", label: compact ? "Match system" : "Auto", icon: <Monitor size={14} />, iconOnly: compact },
        { value: "light", label: "Light", icon: <Sun size={14} />, iconOnly: compact },
        { value: "dark", label: "Dark", icon: <Moon size={14} />, iconOnly: compact },
      ]}
    />
  );
}
