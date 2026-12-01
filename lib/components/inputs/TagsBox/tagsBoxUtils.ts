export const TAG_SEPARATOR = ','

/** Splits comma-separated input into trimmed, non-empty tags */
export function splitTags(input: string): string[] {
  return input
    .split(TAG_SEPARATOR)
    .map((tag) => tag.trim())
    .filter(Boolean)
}

/**
 * Puts the comma-separated tags typed in `input` at `index`, replacing
 * `deleteCount` existing tags. Tags are trimmed; empty and repeated ones are
 * dropped, keeping the first occurrence of each.
 */
export function insertTags(
  tags: string[],
  input: string,
  index: number,
  deleteCount = 0
): string[] {
  const merged = [
    ...tags.slice(0, index),
    ...splitTags(input),
    ...tags.slice(index + deleteCount)
  ]
  return Array.from(new Set(merged))
}
