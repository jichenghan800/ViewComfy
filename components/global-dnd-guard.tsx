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
        const dt = e.dataTransfer;
        if (!dt) return;
        const hasFiles = Array.from(dt.types || []).includes("Files");
        if (!hasFiles) return;
        const file = dt.files?.[0];
        const name = file?.name?.toLowerCase() || "";
        const isJson = file && (file.type === "application/json" || name.endsWith(".json"));
        if (!isJson) return;
        // Prevent default browser behavior only for JSON payloads so other drop targets remain functional
        e.preventDefault();
        dt.dropEffect = "copy";
      } catch { /* ignore */ }
    };
    const onDrop = (e: DragEvent) => {
      try {
        const dt = e.dataTransfer;
        if (!dt) return;
        const files = dt.files;
        if (!files || files.length === 0) return;
        const file = files[0];
        if (!file) return;
        const name = file.name || "workflow.json";
        const isJson = file.type === "application/json" || name.toLowerCase().endsWith(".json");
        if (!isJson) return;
        // Prevent default navigation only for JSON so other file drops pass through
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const text = String(reader.result || "");
            sessionStorage.setItem("vc:pendingJSONName", name);
            sessionStorage.setItem("vc:pendingJSON", text);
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
