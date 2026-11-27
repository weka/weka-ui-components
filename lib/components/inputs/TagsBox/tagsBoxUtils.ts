export const TAG_SEPARATOR = ','

/**
 * Puts the comma-separated tags typed in `input` at `index`, replacing
 * `deleteCount` existing tags. Empty and repeated tags are dropped, keeping
 * the first occurrence of each.
 */
export function insertTags(
  tags: string[],
  input: string,
  index: number,
  deleteCount = 0
): string[] {
  const inputTags = input.split(TAG_SEPARATOR).filter(Boolean)
  const merged = [
    ...tags.slice(0, index),
    ...inputTags,
    ...tags.slice(index + deleteCount)
  ]
  return Array.from(new Set(merged))
}
