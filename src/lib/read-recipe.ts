import type { EditorDraft } from "@/components/recipe-editor";
import type { ImportedRecipe } from "./import-recipe";
import { parseIngredientLine } from "./parse-ingredient";
import { shrinkPhoto } from "./shrink-photo";
import { slotsFromLines } from "./slots";

/**
 * Asks the server to read the photo with Claude. `fallback` means it couldn't
 * (not set up, unreachable, an image type it won't take), so the device
 * should read it instead; otherwise the error is the answer.
 */
export async function readPhoto(
  image: File,
): Promise<{ recipe: ImportedRecipe } | { recipe?: undefined; fallback: boolean; error: string }> {
  const form = new FormData();
  // About 1,600 px on the long side is as much as the model looks at.
  form.set("image", await shrinkPhoto(image, 1600));
  try {
    const response = await fetch("/api/scan", { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.recipe) return { recipe: data.recipe as ImportedRecipe };
    return { fallback: data.fallback ?? response.status >= 500, error: data.error ?? "Couldn't read that photo." };
  } catch {
    return { fallback: true, error: "Couldn't read that photo." };
  }
}

export function toDraft(recipe: ImportedRecipe): EditorDraft {
  return {
    title: recipe.title,
    imageUrl: recipe.imageUrl ?? null,
    sourceUrl: recipe.sourceUrl,
    sourceName: recipe.sourceName ?? null,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    tags: recipe.tags,
    notes: "",
    method: recipe.stepLines.join("\n"),
    nutrition: recipe.nutrition,
    nutritionSource: recipe.nutrition ? "imported" : null,
    mealPeriods: [],
    // One ingredient per line, no swaps yet — add them in the editor.
    slots: slotsFromLines(recipe.ingredientLines, (line) => parseIngredientLine(line).name || line),
  };
}

/**
 * OCR often drops the space after a leading amount ("1lemon"). Put it back —
 * "200 g" parses the same as "200g", so nothing that was right goes wrong.
 */
export function tidyScan(text: string): string {
  return text
    .split("\n")
    .map((line) => line.replace(/^(\s*[\d½¼¾⅓⅔⅛]+(?:[./]\d+)?)(?=[A-Za-z])/, "$1 "))
    .join("\n")
    .trim();
}
