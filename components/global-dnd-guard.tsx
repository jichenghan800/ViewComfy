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
      try {
        const types = Array.from(e.dataTransfer?.types || []);
        if (types.includes("Files")) {
          e.preventDefault(); // prevent default navigation
        }
      } catch {
        // ignore
      }
    };
    const onDrop = (e: DragEvent) => {
      try {
        if ((e.dataTransfer?.files?.length || 0) > 0) {
          e.preventDefault(); // prevent default navigation
          // do not stopPropagation, allow dropzones to handle the event
        }
      } catch {
        // ignore
      }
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

