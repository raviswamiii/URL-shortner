"use client";

import { useEffect } from "react";

/** Share of the remaining distance covered each frame. Lower is smoother but slower. */
const EASE = 0.12;
/** Pixels per "line" when a mouse reports wheel movement in lines (Firefox). */
const LINE_HEIGHT = 16;

/** Wheel movement in pixels, whatever unit the browser reported it in. */
function wheelPixels(event: WheelEvent) {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * LINE_HEIGHT;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight;
  return event.deltaY;
}

/** True when an element between the pointer and the page can still scroll in this direction. */
function canScrollInside(target: EventTarget | null, delta: number) {
  let element = target instanceof Element ? target : null;
  while (element && element !== document.body && element !== document.documentElement) {
    const { overflowY } = getComputedStyle(element);
    if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) {
      const atTop = element.scrollTop <= 0;
      const atBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
      if ((delta < 0 && !atTop) || (delta > 0 && !atBottom)) return true;
    }
    element = element.parentElement;
  }
  return false;
}

/**
 * Smooth mouse-wheel scrolling for the whole page: each wheel step eases to its new position
 * instead of jumping. Touch, keyboard, scrollbar and anchor-link scrolling stay native (anchor
 * links are already smooth through `scroll-behavior` in globals.css). Off when the visitor asks
 * for reduced motion. Inner scroll areas (code blocks, the mobile menu) keep scrolling normally.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let current = window.scrollY;
    let target = current;
    let frame = 0;

    const clamp = (value: number) =>
      Math.min(Math.max(value, 0), document.documentElement.scrollHeight - window.innerHeight);

    const step = () => {
      // Something else moved the page mid-animation (a link, a key, a new page): let it win.
      if (Math.abs(window.scrollY - current) > 2) {
        target = current = window.scrollY;
        frame = 0;
        return;
      }
      current += (target - current) * EASE;
      if (Math.abs(target - current) < 0.5) current = target;
      // "instant" so the page's CSS smooth scrolling doesn't animate each frame a second time.
      window.scrollTo({ top: current, behavior: "instant" });
      frame = current === target ? 0 : requestAnimationFrame(step);
    };

    const onWheel = (event: WheelEvent) => {
      // Leave pinch-zoom, horizontal scrolling and inner scroll areas to the browser.
      if (event.ctrlKey || event.defaultPrevented) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const delta = wheelPixels(event);
      if (delta === 0 || canScrollInside(event.target, delta)) return;

      event.preventDefault();
      if (!frame) target = current = window.scrollY;
      target = clamp(target + delta);
      if (!frame) frame = requestAnimationFrame(step);
    };

    // Other scrolling (keyboard, scrollbar, links, page changes) moves the page directly,
    // so the next wheel animation starts from wherever the page is now.
    const onScroll = () => {
      if (!frame) target = current = window.scrollY;
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
