"use client";

import { useRef, useState } from "react";

/** Where each part of the guide starts, in seconds (from its narration; video/compose in the build notes). */
export const CHAPTERS: { at: number; label: string }[] = [
  { at: 0, label: "What Mandate is" },
  { at: 6, label: "Pick a job" },
  { at: 17.8, label: "Hire, with your money in escrow" },
  { at: 26, label: "Connect a wallet" },
  { at: 31.9, label: "Your agents at work" },
  { at: 39.5, label: "Replay any turn" },
  { at: 45.8, label: "What needs you, and revoking" },
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The guide's player, with its chapters beside it: a chapter seeks the video there and plays it. */
export default function GuidePlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const current = CHAPTERS.reduce((at, c, i) => (now >= c.at ? i : at), 0);
  const go = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at;
    void v.play().catch(() => undefined);
  };
  return (
    <div className="gd__player">
      <video
        ref={video}
        className="gd__video"
        src="/guide/mandate-guide.mp4"
        poster="/guide/mandate-guide-poster.jpg"
        controls
        playsInline
        preload="metadata"
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        aria-label="The Mandate guide, 55 seconds, narrated with captions"
      />
      <ol className="gd__chapters" aria-label="Chapters">
        {CHAPTERS.map((c, i) => (
          <li key={c.at}>
            <button type="button" className="gd__chapter" aria-current={i === current ? "true" : undefined} onClick={() => go(c.at)}>
              <span className="gd__at k-num">{clock(c.at)}</span>
              <span>{c.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
