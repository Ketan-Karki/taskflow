import { Search, X } from "lucide-react";
import { useRef } from "react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

/** Text search with our own clear button (instead of the browser's type="search" chrome). */
export function SearchInput({ value, onChange, placeholder }: SearchInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="search" role="search">
      <Search size={16} aria-hidden />
      <input
        ref={ref}
        className="input"
        type="text"
        inputMode="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && value && onChange("")}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
