import { revalidatePath, revalidateTag } from "next/cache";

/**
 * How long a public page is kept before it is rebuilt from the database.
 *
 * It was 60 seconds, which only helps when the same page is opened twice in a
 * minute. Crawlers walk 1,388 restaurants one page at a time, so nearly every
 * visit rebuilt a page: about 17,000 database reads on 2026-12-30, around the
 * clock. Restaurant data rarely changes, so 30 days is safe as long as:
 *
 *   1. a change made on this site refreshes the pages at once
 *      (`refreshPublicPages`), and
 *   2. a failed read never becomes a saved page (`failLoudly` in
 *      `fail-loudly.ts`).
 *
 * Changes made anywhere else (the iOS app, the database itself) do NOT call
 * `refreshPublicPages`, so they can take up to this long to show here.
 * Redeploying rebuilds everything.
 *
 * Next reads `export const revalidate` at build time and needs a plain number,
 * so the pages repeat this value; `page-caching.test.ts` keeps them equal.
 */
export const PUBLIC_PAGE_SECONDS = 2_592_000;

/** Labels the saved home page data, which is stored separately from pages. */
export const HOME_TAG = "home-data";

/**
 * Folder paths, not URLs: Next matches these against `src/app`, so the `(app)`
 * group is required. Without it `revalidatePath` does nothing and reports no
 * error. `page-caching.test.ts` checks that each folder exists.
 */
export const PAGES_SHOWING_TAGS = [
  "/(app)/restaurants",
  "/(app)/restaurants/[slug]",
  "/(app)/lists/[slug]",
  "/(app)/tastemakers",
  "/(app)/tastemakers/[slug]",
] as const;

/** Call after any write that public pages display. Each page is rebuilt on its next visit. */
export function refreshPublicPages(): void {
  for (const path of PAGES_SHOWING_TAGS) revalidatePath(path, "page");
  revalidateTag(HOME_TAG);
}
