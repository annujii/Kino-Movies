"use client";

import { useEffect, useState } from "react";
import { getNote, saveNote } from "@/lib/taste";
import { useUi } from "./UiProvider";

const REACTIONS = [
  { key: "fire", label: "Epic" },
  { key: "love", label: "Loved it" },
  { key: "good", label: "Worth it" },
  { key: "meh", label: "Meh" },
];

export default function WatchInteractions({ mediaType, tmdbId, title }) {
  const { notify } = useUi();
  const storageKey = `streamhub_react_${mediaType}_${tmdbId}`;
  const [picked, setPicked] = useState(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setPicked(saved);
    } catch {
      // ignore
    }
    const existingNote = getNote(mediaType, tmdbId);
    if (existingNote) setNoteText(existingNote);
  }, [storageKey, mediaType, tmdbId]);

  function handleReact(key, label) {
    const next = picked === key ? null : key;
    setPicked(next);
    try {
      if (next) window.localStorage.setItem(storageKey, next);
      else window.localStorage.removeItem(storageKey);
      window.dispatchEvent(new Event("streamhub-storage"));
    } catch {
      // ignore
    }
    if (next) notify(`You rated "${title}" as ${label}`, "success");
  }

  function handleSaveNote(e) {
    e.preventDefault();
    saveNote(mediaType, tmdbId, noteText);
    notify(noteText.trim() ? "Personal note saved locally." : "Note cleared", "success");
    if (!noteText.trim()) setNoteOpen(false);
  }

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      notify("Link copied to clipboard.", "success");
    } catch {
      // ignore cancelled share
    }
  }

  return (
    <div className="pt-6 pb-6 hairline-t hairline-b space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-[var(--muted)] mr-1">Your vibe</span>
          {REACTIONS.map((r) => {
            const active = picked === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => handleReact(r.key, r.label)}
                className={`px-4 py-1.5 rounded-full text-[13px] border transition-colors ${
                  active
                    ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold"
                    : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setNoteOpen((v) => !v)}
            className={`px-4 py-1.5 rounded-full text-[13px] border transition-colors ${
              noteOpen || noteText
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-[var(--line)] text-[var(--text-2)] hover:border-[var(--text)]"
            }`}
          >
            {noteText ? "My note" : "Add note"}
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="btn-secondary py-1.5 px-4 text-[13px]"
          >
            Share
          </button>
        </div>
      </div>

      {noteOpen && (
        <form onSubmit={handleSaveNote} className="flex flex-col sm:flex-row gap-2.5 pt-2 animate-fade-in">
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder='e.g. "Stopped at 42:15 — unforgettable twist"'
            className="flex-1 h-11 px-4 rounded-full bg-transparent border border-[var(--line)] text-[14px] text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" className="btn-primary h-11 py-0 px-6 shrink-0">
            Save note
          </button>
        </form>
      )}
    </div>
  );
}
