import { useState } from "react";

/** Editable list of names (facilitators, youth mentors). */
export function NameList({ label, names, onChange }: { label: string; names: string[]; onChange: (n: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v && !names.includes(v)) onChange([...names, v]);
    setDraft("");
  };
  return (
    <div className="name-list">
      <div className="label">{label}</div>
      <div className="chips">
        {names.map((n) => (
          <span key={n} className="chip static">
            {n}
            <button type="button" aria-label={`Remove ${n}`} onClick={() => onChange(names.filter((x) => x !== n))}>
              ×
            </button>
          </span>
        ))}
        {names.length === 0 && <span className="muted small">None added</span>}
      </div>
      <div className="row">
        <input
          value={draft}
          placeholder="Add a name"
          aria-label={`Add ${label.toLowerCase()}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" onClick={add}>Add</button>
      </div>
    </div>
  );
}
