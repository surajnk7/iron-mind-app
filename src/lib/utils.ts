import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our custom type scale and shadows. Without this it treats
 * `text-h3` / `text-caption` / `text-micro` as text *colours* and silently deletes the
 * real colour class next to them (e.g. `text-white` on a primary button).
 * Regression-tested in utils.test.ts.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["numeral", "display", "h1", "h2", "h3", "body", "caption", "micro"] }],
      shadow: [{ shadow: ["card", "float", "cta"] }],
    },
  },
});

/** Merge conditional class names, resolving Tailwind conflicts. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
