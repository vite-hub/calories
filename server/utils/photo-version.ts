import { createHash } from "node:crypto";

/**
 * Changes when a meal gets another photo. A new photo reuses the meal's path, so the version also needs Telegram's
 * photo ID. It is a hash because photo URLs are public and the path is not.
 */
export function photoVersion(photo: { photoFileId: string | null; photoPath: string }) {
  return createHash("sha256").update(JSON.stringify([photo.photoPath, photo.photoFileId])).digest("hex").slice(0, 16);
}
