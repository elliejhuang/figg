type Shot = { url: string; isCover: boolean; position: number; planMealId: number | null; createdAt: Date };

const MINUTE = 60_000;

/**
 * The photos a recipe's plate swipes through: the one on its plate, then those added to it since, like the ones from recipes
 * merged into it. One she replaced sits before the cover (see `api/photos`) and stays out, and so does a photo of a single
 * time it was made, which History has. Until Dec 24, 2026 a meal's photo was saved a second time for its recipe, seconds later: that copy stays out too.
 */
export function platePhotos(photos: Shot[], fallback: string | null): string[] {
  const inOrder = photos.toSorted((a, b) => a.position - b.position);
  const cover = inOrder.find((p) => p.isCover) ?? inOrder[0];
  if (!cover) return fallback ? [fallback] : [];
  const isCopy = (p: Shot) => cover.planMealId !== null && Math.abs(+p.createdAt - +cover.createdAt) < MINUTE;
  const after = inOrder.filter((p) => p !== cover && p.position > cover.position && p.planMealId === null && !isCopy(p));
  return [...new Set([cover.url, ...after.map((p) => p.url)])];
}
