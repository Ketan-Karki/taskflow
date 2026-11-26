import { useTheme, type ThemePreference } from "./ThemeProvider";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** macOS-style Appearance control: Auto follows the system setting. */
export function ThemeSwitcher({ full = false, className = "" }: { full?: boolean; className?: string }) {
  const { preference, setPreference } = useTheme();
  return (
    <div className={`segmented ${full ? "full" : ""} ${className}`} role="radiogroup" aria-label="Appearance">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={preference === value}
          aria-label={value === "system" ? "Auto (match system appearance)" : `${label} appearance`}
          onClick={() => setPreference(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
