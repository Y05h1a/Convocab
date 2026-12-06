"use client";
import {
  registers,
  domains,
  usageNames,
  type VocabularyUsage,
} from "@/lib/vocabulary-labels";

export function VocabularyUsageEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: VocabularyUsage;
  onChange: (value: VocabularyUsage) => void;
  disabled?: boolean;
}) {
  return (
    <details className="usage-editor">
      <summary>
        Usage labels <span className="muted">(optional)</span>
      </summary>
      <p>
        Choose all that fit. No selection means unknown. Suggested labels can be
        corrected.
      </p>
      {(["registers", "domains"] as const).map((kind) => (
        <fieldset key={kind} disabled={disabled}>
          <legend>{kind === "registers" ? "Speech style" : "Topic"}</legend>
          <div className="usage-choices">
            {(kind === "registers" ? registers : domains).map((option) => (
              <label key={option}>
                <input
                  type="checkbox"
                  checked={
                    (value[kind] as readonly string[] | undefined)?.includes(
                      option,
                    ) || false
                  }
                  onChange={(e) => {
                    const old = value[kind] || [];
                    onChange({
                      ...value,
                      [kind]: e.target.checked
                        ? [...old, option]
                        : old.filter((item) => item !== option),
                    });
                  }}
                />
                {usageNames[option]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </details>
  );
}
export function VocabularyUsageTags({ value }: { value: VocabularyUsage }) {
  const labels = [...(value.registers || []), ...(value.domains || [])];
  if (!labels.length) return null;
  return (
    <span className="usage-tags" aria-label="Usage labels">
      {labels.map((label) => (
        <span key={label}>{usageNames[label]}</span>
      ))}
    </span>
  );
}

