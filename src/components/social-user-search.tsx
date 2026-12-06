"use client";
import "@/app/social-user-search.css";
import { useEffect, useId, useState } from "react";

type Match = { username: string; name: string };
const samples: Match[] = [
  { username: "mei", name: "Mei Chen" },
  { username: "alex", name: "Alex Rivera" },
];

export function SocialUserSearch({
  value,
  onChange,
  disabled,
  preview = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  preview?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState("");
  const query = value.trim().replace(/^@/, "").toLowerCase();
  const searchable =
    query.length >= 2 && query.length <= 64 && !query.includes("@");
  useEffect(() => {
    setMatches([]);
    setActive(-1);
    setStatus("");
    if (!open || !searchable || disabled) return;
    const controller = new AbortController();
    setStatus("Searching…");
    const timer = setTimeout(async () => {
      try {
        let users: Match[];
        if (preview)
          users = samples.filter((user) => user.username.includes(query));
        else {
          const response = await fetch(
            `/api/social/users?q=${encodeURIComponent(query)}`,
            { signal: controller.signal },
          );
          if (!response.ok)
            throw new Error(
              "Search unavailable. Try again or enter the full username.",
            );
          users = await response.json();
        }
        if (controller.signal.aborted) return;
        setMatches(users);
        setStatus(users.length ? "" : "No matching usernames.");
      } catch {
        if (!controller.signal.aborted)
          setStatus(
            "Search unavailable. Try again or enter the full username.",
          );
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, searchable, disabled, preview]);
  function select(user: Match) {
    onChange(`@${user.username}`);
    setMatches([]);
    setOpen(false);
    setActive(-1);
  }
  return (
    <div className="social-user-search">
      <label htmlFor={id}>Username or email</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && searchable}
        aria-controls={`${id}-results`}
        aria-activedescendant={
          open && active >= 0 ? `${id}-option-${active}` : undefined
        }
        required
        maxLength={254}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        disabled={disabled}
        value={value}
        placeholder="@username or name@example.com"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setMatches([]);
          setActive(-1);
          onChange(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (matches.length)
              setActive((current) =>
                event.key === "ArrowDown"
                  ? (current + 1) % matches.length
                  : current <= 0
                    ? matches.length - 1
                    : current - 1,
              );
          } else if (
            event.key === "Enter" &&
            open &&
            active >= 0 &&
            matches[active]
          ) {
            event.preventDefault();
            select(matches[active]);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && searchable && (
        <div className="social-user-dropdown">
          <ul id={`${id}-results`} role="listbox" aria-label="Matching users">
            {matches.map((user, index) => (
              <li
                key={user.username}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={active === index}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(user)}
              >
                <strong>{user.name}</strong>
                <span>@{user.username}</span>
              </li>
            ))}
          </ul>
          {status && <p role="status">{status}</p>}
        </div>
      )}
      {open && query.length < 2 && (
        <p className="social-search-hint">
          Type at least two username characters.
        </p>
      )}
    </div>
  );
}

