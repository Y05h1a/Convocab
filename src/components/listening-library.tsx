"use client";
import { useState } from "react";
import { AudioLines, Headphones, Play, Search, Trash2 } from "lucide-react";
import type { Lesson } from "@/lib/types";
import { timestamp } from "@/lib/utils";

export function ListeningLibrary({
  lessons,
  activeId,
  onOpen,
  onDelete,
}: {
  lessons: Lesson[];
  activeId?: string;
  onOpen: (lesson: Lesson) => void;
  onDelete: (lesson: Lesson) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = lessons.filter((item) =>
    item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <aside className="library-rail" aria-label="Listening library">
      <div className="library-heading">
        <span className="eyebrow">YOUR COLLECTION</span>
        <span className="library-count">{lessons.length}</span>
      </div>
      <h2>Listening library</h2>
      <p className="library-intro">Your videos, recordings, and transcripts.</p>
      {lessons.length > 0 && (
        <label className="library-search">
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Search listening library"
            placeholder="Find a transcript…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      <div className="library-items">
        {filtered.map((item) => (
          <div
            className={`library-item${activeId === item.id ? " is-selected" : ""}`}
            key={item.id}
          >
            <button
              className="library-open"
              aria-label={`Open ${item.title}`}
              aria-current={activeId === item.id ? "true" : undefined}
              onClick={() => onOpen(item)}
            >
              <span className="library-source">
                {item.source === "youtube" ? (
                  <Play size={13} />
                ) : (
                  <AudioLines size={14} />
                )}
                {item.source === "youtube" ? "YouTube" : "Audio"}
              </span>
              <strong>{item.title}</strong>
              <span className="library-meta">
                {timestamp(item.duration)}
                {item.source === "youtube" ? " captions" : ""}
                <span>·</span>
                {item.status.replaceAll("_", " ")}
              </span>
            </button>
            <button
              className="library-delete icon-button"
              aria-label={`Delete ${item.title}`}
              title="Delete transcript"
              onClick={() => onDelete(item)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {!filtered.length && (
          <div className="library-empty">
            <Headphones size={27} />
            <strong>
              {lessons.length
                ? "No matching transcripts"
                : "No transcripts yet"}
            </strong>
            <p>
              {lessons.length
                ? "Try a different title."
                : "Import a YouTube video or upload audio to start your collection."}
            </p>
            {lessons.length > 0 && (
              <button
                className="button button-outline"
                onClick={() => setQuery("")}
              >
                Clear search
              </button>
            )}
          </div>
        )}
      </div>
      <div className="library-footnote">
        <span className="status-dot" />
        Select a transcript to open it here.
      </div>
    </aside>
  );
}
