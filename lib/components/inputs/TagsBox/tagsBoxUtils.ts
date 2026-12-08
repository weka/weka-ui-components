export const TAG_SEPARATOR = ','

/**
 * Splits comma-separated input into tags, dropping blank ones. Spaces around
 * commas are removed, but a single tag keeps its spaces: they can be part of
 * it, such as a regular expression
 */
export function splitTags(input: string): string[] {
  const parts = input.split(TAG_SEPARATOR)
  const tags = parts.length > 1 ? parts.map((part) => part.trim()) : parts
  return tags.filter((tag) => tag.trim())
}

/**
 * Puts the comma-separated tags typed in `input` at `index`, replacing
 * `deleteCount` existing tags. Blank and repeated tags are dropped, keeping
 * the first occurrence of each.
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
