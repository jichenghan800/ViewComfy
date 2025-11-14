"use client";

import { useEffect } from "react";

/**
 * GlobalDndGuard prevents the browser from navigating away
 * when files are dragged and dropped anywhere on the page.
 * It only calls preventDefault (not stopPropagation) so that
 * inner dropzones still receive the drop event.
 */
export default function GlobalDndGuard() {
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      // Prevent default browser behavior for any dragover to avoid navigation/replace
      e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      // Prevent default browser navigation on any drop (files, links, text)
      e.preventDefault();
      // Do NOT stopPropagation so inner dropzones still receive the drop event
    };
    window.addEventListener("dragover", onDragOver, { capture: true });
    window.addEventListener("drop", onDrop, { capture: true });
    document.addEventListener("dragover", onDragOver, { capture: true });
    document.addEventListener("drop", onDrop, { capture: true });
    return () => {
      window.removeEventListener("dragover", onDragOver, { capture: true } as EventListenerOptions);
      window.removeEventListener("drop", onDrop, { capture: true } as EventListenerOptions);
      document.removeEventListener("dragover", onDragOver, { capture: true } as EventListenerOptions);
      document.removeEventListener("drop", onDrop, { capture: true } as EventListenerOptions);
    };
  }, []);
  return null;
}
