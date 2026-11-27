export const DEFAULT_FONT_SIZE = 16
export const FONT_SIZE_STORAGE_KEY = 'text-editor-font-size'

/** First character of a line filter tag; the rest is the text to match */
export const TAG_PREFIXES = {
  INCLUDE: '+',
  EXCLUDE: '-'
} as const
