"use client";

import { useState } from "react";

export type WalkthroughVideo = {
  /** Tab label, e.g. "English". */
  label: string;
  /** YouTube video id (the part after youtu.be/). */
  id: string;
  /** Accessible title for the embedded player. */
  title: string;
  /** BCP 47 language of the video, e.g. "en" or "hi". */
  lang: string;
};

/** A YouTube walkthrough with one tab per language. Only the selected video is embedded. */
export function VideoWalkthrough({ videos }: { videos: WalkthroughVideo[] }) {
  const [active, setActive] = useState(0);
  const video = videos[active];

  return (
    <div className="not-prose my-6 overflow-hidden rounded-lg border border-gray-200">
      <div role="tablist" aria-label="Video language" className="flex gap-1 border-b border-gray-200 bg-gray-50 px-2 pt-2">
        {videos.map((v, i) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`video-tab-${v.id}`}
            aria-selected={i === active}
            aria-controls={`video-panel-${v.id}`}
            onClick={() => setActive(i)}
            className={
              "rounded-t-md px-4 py-2 text-sm font-semibold transition-colors " +
              (i === active
                ? "border border-b-0 border-gray-200 bg-white text-[var(--primary)]"
                : "text-gray-600 hover:text-gray-900")
            }
          >
            {v.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`video-panel-${video.id}`} aria-labelledby={`video-tab-${video.id}`} className="bg-black">
        <iframe
          key={video.id}
          className="aspect-video w-full"
          src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0`}
          title={video.title}
          lang={video.lang}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      <p className="border-t border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
        Can&apos;t see the player?{" "}
        <a className="font-semibold text-[var(--primary)] hover:underline" href={`https://youtu.be/${video.id}`} target="_blank" rel="noopener noreferrer">
          Watch “{video.title}” on YouTube
        </a>
      </p>
    </div>
  );
}
