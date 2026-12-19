import type { SyntheticEvent } from "react";
import {ajesImageUrl} from "../../lib/catalog/ajes-query";
const pending = new WeakMap<HTMLImageElement, ReturnType<typeof setTimeout>>();
const attempts = new WeakMap<HTMLImageElement, {src: string; count: number}>();

export function cancelProtectedPhotoRetry(image: HTMLImageElement) {
  const timer = pending.get(image);
  if (timer !== undefined) clearTimeout(timer);
  pending.delete(image);
}

/** Start a new bounded cycle only after an explicit user retry. */
export function retryPhotoManually(image: HTMLImageElement) {
  const src = image.getAttribute("src") || "";
  if (!src || !image.isConnected) return false;
  cancelProtectedPhotoRetry(image);
  attempts.delete(image);
  delete image.dataset.photoRetried;
  image.src = src;
  return true;
}

/** Bounded, spaced retries of the same signed or validated AJ image URL. */
export function retryProtectedPhotoImage(image: HTMLImageElement) {
  const src = image.getAttribute("src") || "";
  // Use the existing source allowlist only for eligibility. Keep the exact
  // image URL and rendition; never replace it with the normalized return value.
  if (!src.startsWith("/api/catalog/photo/") && !ajesImageUrl(src)) return false;
  if (pending.has(image)) return true;
  const previous = attempts.get(image);
  const count = previous?.src === src ? previous.count : 0;
  if (count >= 2) return false;
  image.dataset.photoRetried = src;
  const timer = setTimeout(() => {
    pending.delete(image);
    if (!image.isConnected || image.getAttribute("src") !== src || (image.complete && image.naturalWidth > 0)) return;
    attempts.set(image, {src, count: count + 1});
    image.src = src;
  }, src.startsWith("/api/catalog/photo/") ? (count === 0 ? 15_000 : 35_000) + Math.random() * 3000 : (count === 0 ? 800 : 4000) + Math.random() * 500);
  pending.set(image, timer);
  return true;
}

export function retryProtectedPhoto(event: SyntheticEvent<HTMLImageElement>) {
  return retryProtectedPhotoImage(event.currentTarget);
}
