"use client";

import { useState } from "react";

export default function ShowAllPodcasts({
  total,
  children,
}: {
  total: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && children}
      <button type="button" className="podcast-show-all" onClick={() => setOpen(!open)}>
        {open ? "Show top podcasts only" : `See all ${total} podcasts →`}
      </button>
    </>
  );
}
