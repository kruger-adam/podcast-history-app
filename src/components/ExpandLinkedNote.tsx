"use client";

import { useEffect } from "react";

// When the page is opened via a share link (/u/name#<episode-uuid>), expand
// that episode's full notes (why I listened + takeaways) and scroll to it.
// Runs after hydration: doing this in an inline script before React hydrates
// caused a hydration mismatch that re-rendered the page and undid the expansion.
export default function ExpandLinkedNote() {
  useEffect(() => {
    function expand() {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const el = document.getElementById(hash);
      if (!el) return;
      let details = el.closest("details");
      while (details) {
        details.open = true;
        details = details.parentElement?.closest("details") ?? null;
      }
      el.querySelector(".episode-notes")?.classList.add("expanded");
      el.scrollIntoView({ block: "start" });
    }
    expand();
    window.addEventListener("hashchange", expand);
    return () => window.removeEventListener("hashchange", expand);
  }, []);
  return null;
}
