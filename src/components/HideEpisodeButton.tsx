"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

interface HideEpisodeButtonProps {
  episodeUuid: string;
  initialHidden: boolean;
}

export default function HideEpisodeButton({ episodeUuid, initialHidden }: HideEpisodeButtonProps) {
  const router = useRouter();
  const [hidden, setHidden] = useState(initialHidden);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();

  async function toggle() {
    const next = !hidden;
    setSaving(true);
    setError(false);
    try {
      const res = await fetch("/api/episodes/hidden", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episode_uuid: episodeUuid, hidden: next }),
      });
      if (!res.ok) throw new Error();
      setHidden(next);
      startTransition(() => router.refresh());
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="hide-episode">
      <button
        type="button"
        className="hide-episode-btn"
        onClick={toggle}
        disabled={saving}
        title={hidden ? "Show this episode on your public page" : "Hide this episode from your public page"}
      >
        {saving ? "Saving..." : hidden ? "Unhide" : "Hide"}
      </button>
      {error && <span className="hide-episode-error">Couldn&apos;t save. Try again.</span>}
    </span>
  );
}
