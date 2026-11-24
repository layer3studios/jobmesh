'use client';
// FILE: src/components/seeker/blog/BlogReader.tsx
// The two reading aids on an article page: the progress rail at the very top
// and the active-section highlight in the contents list.
//
// Both exist for the same measured reason. Average scroll depth is around 50%
// on desktop and 45% on mobile, so most readers never see the second half of
// an article and have no sense of how much is left. A rail answers "how much
// more", and a contents list that tracks position answers "where am I" — the
// two questions a skimming reader asks before deciding to keep going.
//
// Progressive enhancement: the article is fully readable with this component
// absent or its JavaScript never running. The rail starts at zero width and
// the contents links work as plain anchors.
import { useEffect, useRef } from 'react';

interface Props {
  /** Heading ids, in document order, matching the contents links. */
  headingIds: string[];
}

export default function BlogReader({ headingIds }: Props) {
  const barRef = useRef<HTMLDivElement | null>(null);

  // ── Progress rail ────────────────────────────────────────────────────────
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;

    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      // The scrollable distance, not the page height: on a short article these
      // differ, and dividing by the wrong one pins the rail at 100% forever.
      const scrollable = doc.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      // scaleX only — transforms do not trigger layout, and this runs on
      // every scroll frame.
      bar.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      // Coalesce to one update per frame; scroll fires far more often.
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // ── Active section in the contents list ──────────────────────────────────
  useEffect(() => {
    if (headingIds.length === 0) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;

    const links = new Map<string, HTMLAnchorElement>();
    for (const id of headingIds) {
      const link = document.querySelector<HTMLAnchorElement>(`[data-toc-for="${CSS.escape(id)}"]`);
      if (link) links.set(id, link);
    }
    const headings = headingIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return undefined;

    // Track which headings are on screen rather than reacting to each crossing
    // in isolation: scrolling fast fires several at once, and the topmost
    // visible one is the section the reader is actually in.
    const onScreen = new Set<string>();

    const paint = () => {
      let activeId: string | null = null;
      if (onScreen.size > 0) {
        activeId = headingIds.find((id) => onScreen.has(id)) ?? null;
      } else {
        // Between headings: the last one scrolled past is still the section.
        for (const heading of headings) {
          if (heading.getBoundingClientRect().top <= 120) activeId = heading.id;
        }
      }
      for (const [id, link] of links) {
        link.dataset.active = String(id === activeId);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onScreen.add(entry.target.id);
          else onScreen.delete(entry.target.id);
        }
        paint();
      },
      // A band across the upper middle of the viewport: a heading counts as
      // "current" once it reaches reading position, not when it first appears
      // at the very bottom of the screen.
      { rootMargin: '-80px 0px -65% 0px', threshold: 0 },
    );

    for (const heading of headings) observer.observe(heading);
    paint();

    const onScroll = () => { if (onScreen.size === 0) paint(); };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [headingIds]);

  return (
    <div className="bl-progress" aria-hidden="true">
      <div className="bl-progress__bar" ref={barRef} />
    </div>
  );
}
