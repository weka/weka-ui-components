export const TAG_SEPARATOR = ','

/**
 * Splits comma-separated input into tags, dropping blank ones. Only spaces
 * around commas are removed: other spaces can be part of a tag, such as a
 * regular expression
 */
export function splitTags(input: string): string[] {
  const parts = input.split(TAG_SEPARATOR)
  const lastIndex = parts.length - 1
  return parts
    .map((part, index) => {
      const startTrimmed = index > 0 ? part.trimStart() : part
      return index < lastIndex ? startTrimmed.trimEnd() : startTrimmed
    })
    .filter((tag) => tag.trim())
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
