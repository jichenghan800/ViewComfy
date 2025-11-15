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
      try {
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = "copy";
        }
      } catch { /* ignore */ }
    };
    const onDrop = (e: DragEvent) => {
      // Prevent default browser navigation on any drop (files, links, text)
      e.preventDefault();
      // Do NOT stopPropagation so inner dropzones still receive the drop event

      try {
        // Opportunistically capture JSON file drops globally so that
        // even on non-editor pages we can redirect the payload to the editor.
        const dt = e.dataTransfer;
        if (!dt) return;
        const files = dt.files;
        if (!files || files.length === 0) return;
        const file = files[0];
        if (!file) return;
        const name = file.name || "workflow.json";
        const isJson = file.type === "application/json" || name.toLowerCase().endsWith(".json");
        if (!isJson) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const text = String(reader.result || "");
            // Persist once (session scoped) so that editor can pick it up after tab switch
            sessionStorage.setItem("vc:pendingJSONName", name);
            sessionStorage.setItem("vc:pendingJSON", text);
            // Also dispatch a custom event to allow immediate reaction (e.g., switch tab)
            const ev = new CustomEvent("vc:pending-json", { detail: { name, text } });
            window.dispatchEvent(ev);
          } catch (err) {
            console.error("Failed to stash dropped JSON:", err);
          }
        };
        reader.readAsText(file);
      } catch (err) {
        console.error("Global drop handler failed:", err);
      }
    };
    const opts = { capture: true } as AddEventListenerOptions;
    window.addEventListener("dragover", onDragOver, opts);
    window.addEventListener("drop", onDrop, opts);
    document.addEventListener("dragover", onDragOver, opts);
    document.addEventListener("drop", onDrop, opts);
    return () => {
      window.removeEventListener("dragover", onDragOver, opts as EventListenerOptions);
      window.removeEventListener("drop", onDrop, opts as EventListenerOptions);
      document.removeEventListener("dragover", onDragOver, opts as EventListenerOptions);
      document.removeEventListener("drop", onDrop, opts as EventListenerOptions);
    };
  }, []);
  return null;
}
