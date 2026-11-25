// Patch version strings and links in ONE place. Plain constants only: this file is imported by the
// header, live strip and home banner, so it must never import the patch JSON (~450 KB, lazy chunk).

/** The patch page's base version: its URL is /patch/<PATCH_BASE>. */
export const PATCH_BASE = '7.42';
/** Newest follow-up layered on the base (7.42a). Equals PATCH_BASE when there is none. */
export const PATCH_LATEST = '7.42a';
/** Query value of the "What changed in 7.42a" tab. */
export const PATCH_LATEST_TAB = '742a';
/** 7.42a release date, UTC (Valve's feed timestamp is 2026-11-24 08:00 UTC). */
export const PATCH_LATEST_DATE = '2026-11-24';

export const PATCH_PATH = `/patch/${PATCH_BASE}`;
export const PATCH_LATEST_PATH = `${PATCH_PATH}?tab=${PATCH_LATEST_TAB}`;
/** Short URL people can share; redirects to PATCH_LATEST_PATH. */
export const PATCH_LATEST_SHORT_PATH = `/patch/${PATCH_LATEST}`;
