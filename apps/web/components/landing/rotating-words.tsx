"use client";

import * as React from "react";

const WORD_MS = 2200;

/**
 * The rotating part of the "Waka finishes the work …" headline. Every word sits in one grid cell and only the current
 * one is visible, so the headline keeps the size of the longest word and the page below never moves. It rotates while
 * on screen and pauses off screen. Screen readers and search engines get the whole sentence elsewhere; this part is
 * decorative. Reduced motion shows the first word.
 */
export function RotatingWords({ words, suffix = "", className }: { words: readonly string[]; suffix?: string; className?: string }) {
  const [index, setIndex] = React.useState(0);
  const [onScreen, setOnScreen] = React.useState(false);
  const root = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !root.current) return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      setOnScreen(entry.isIntersecting);
    }, { threshold: 0.1 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (!onScreen || words.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % words.length);
    }, WORD_MS);
    return () => window.clearInterval(timer);
  }, [onScreen, words.length]);

  return (
    <span ref={root} aria-hidden className={`inline-grid ${className ?? ""}`}>
      {words.map((word, i) => (
        <span key={word} className={`col-start-1 row-start-1 ${i === index ? "landing-word-in" : "invisible"}`}>
          {word}
          {suffix ? <span className="text-[#111111]">{suffix}</span> : null}
        </span>
      ))}
    </span>
  );
}
