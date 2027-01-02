/// <reference path="../cloudflare-workers.d.ts" />
import { blob } from "vite-hub/blob";

/** Shared by the photo route and the preparation below: another size would be another stored file. */
export const photoPreview = { width: 768, height: 768, fit: "inside", format: "jpeg", quality: 80 } as const;

async function storePhotoPreviews(paths: string[]) {
  // One at a time: decoding several large photos together can exhaust the Worker's memory.
  for (const path of paths) {
    try {
      await blob.serve(new Request("https://preview.invalid", { method: "HEAD" }), path, { variant: photoPreview });
    } catch (error) {
      console.error("[calories] Photo preview failed", error);
    }
  }
}

/**
 * Stores the previews before anyone opens them. The photo route creates any that is missing.
 * The Agent's own `waitUntil` would hold the chat, and its next message, until the last preview is stored.
 */
export async function preparePhotoPreviews(paths: string[]) {
  if (!paths.length) return;
  const stored = storePhotoPreviews(paths);
  // Development runs on Node, which cannot load this module and does not stop the work after the reply.
  if (!import.meta.dev) (await import("cloudflare:workers")).waitUntil(stored);
}
