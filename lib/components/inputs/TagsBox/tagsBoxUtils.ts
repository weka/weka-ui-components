export const TAG_SEPARATOR = ','

const SEPARATOR_WITH_SPACES = new RegExp(`\\s*${TAG_SEPARATOR}\\s*`)

/**
 * Splits comma-separated input into tags, dropping blank ones. Only spaces
 * around commas are removed: other spaces can be part of a tag, such as a
 * regular expression
 */
export function splitTags(input: string): string[] {
  return input.split(SEPARATOR_WITH_SPACES).filter((tag) => tag.trim())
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
