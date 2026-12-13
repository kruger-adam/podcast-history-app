"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeForSearch } from "@/lib/search";

// Filters the server-rendered profile feed in place. Each feed item carries a
// data-search attribute (podcast, title, notes, already normalized) and each
// month is wrapped in a .month-group; this component toggles `hidden` on them.
// Every word in the query must appear somewhere in the item.
export default function FeedSearch({ total }: { total: number }) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState(total);
  const inputRef = useRef<HTMLInputElement>(null);

  // Start from ?q= so searches can be shared.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setQuery(q);
  }, []);

  // "/" focuses the search box, as on many sites.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    let count = 0;

    document.querySelectorAll<HTMLElement>(".month-group").forEach((group) => {
      let visibleInGroup = 0;
      group.querySelectorAll<HTMLElement>("[data-search]").forEach((item) => {
        const text = item.dataset.search || "";
        const match = !searching || terms.every((t) => text.includes(t));
        item.hidden = !match;
        if (match) visibleInGroup++;

        // If the match is in the notes, open them so the match can be seen.
        const notes = item.querySelector<HTMLElement>(".episode-notes");
        if (notes) {
          const noteText = item.dataset.searchNotes || "";
          const inNotes = searching && match && terms.some((t) => noteText.includes(t));
          if (inNotes && !notes.classList.contains("expanded")) {
            notes.classList.add("expanded");
            notes.dataset.searchExpanded = "1";
          } else if (!inNotes && notes.dataset.searchExpanded) {
            notes.classList.remove("expanded");
            delete notes.dataset.searchExpanded;
          }
        }
      });
      group.hidden = visibleInGroup === 0;
      count += visibleInGroup;
    });

    document.querySelectorAll<HTMLElement>(".hide-while-searching").forEach((el) => {
      el.hidden = searching;
    });

    setMatches(count);

    const url = new URL(window.location.href);
    if (searching) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }, [query]);

  const searching = query.trim().length > 0;

  return (
    <div className="feed-search">
      <input
        ref={inputRef}
        type="search"
        className="feed-search-input"
        placeholder="Search podcasts, episodes and notes"
        aria-label="Search podcasts, episodes and notes"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery("");
        }}
      />
      {searching && (
        <div className="feed-search-status" role="status">
          {matches === 0
            ? "No matching episodes"
            : `${matches} ${matches === 1 ? "match" : "matches"}`}
        </div>
      )}
    </div>
  );
}
