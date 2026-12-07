import type { SavedArtwork } from '../types/game.ts';

const STORAGE_KEY = 'colorquest-gallery-v1';
const MAX_SAVED_ARTWORKS = 24;

export function loadSavedArtworks(): SavedArtwork[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      item =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.artworkDataUrl === 'string'
    );
  } catch {
    return [];
  }
}

export function saveArtworkToGallery(
  artwork: Omit<SavedArtwork, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): { saved: SavedArtwork; all: SavedArtwork[]; evictedOldest: boolean } {
  const existing = loadSavedArtworks();
  const entry: SavedArtwork = {
    ...artwork,
    id: artwork.id || `art-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: artwork.createdAt || new Date().toISOString(),
  };

  let next = [entry, ...existing.filter(item => item.id !== entry.id)].slice(0, MAX_SAVED_ARTWORKS);
  let evictedOldest = false;

  // Attempt persistence with graceful eviction if browser localStorage quota is tight
  while (next.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return { saved: entry, all: next, evictedOldest };
    } catch {
      if (next.length === 1) {
        // Drop sourceImageUrl if still over quota on single giant entry
        const slimEntry: SavedArtwork = {
          ...entry,
          sourceImageUrl: null,
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify([slimEntry]));
          return { saved: slimEntry, all: [slimEntry], evictedOldest: true };
        } catch {
          throw new Error('Browser storage quota is full. Delete older gallery artworks to save more.');
        }
      }
      next = next.slice(0, -1);
      evictedOldest = true;
    }
  }

  return { saved: entry, all: next, evictedOldest };
}

export function deleteArtworkFromGallery(id: string): SavedArtwork[] {
  const existing = loadSavedArtworks();
  const next = existing.filter(item => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
