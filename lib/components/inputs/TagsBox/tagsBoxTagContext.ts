import type { ReactElement } from 'react'

import { createContext, useContext } from 'react'

export interface TagOption {
  label: string
  value: unknown
}

export interface TagsBoxTagContextValue {
  getTagTooltip?: (tag: string) => ReactElement | string
  isEditable: boolean
  onTagEdit: (tag: string) => void
  /** The one editable tag that is a Tab stop; arrow keys move between tags */
  tabStopTag?: string
  onTagFocus: (tag: string) => void
}

export const TagsBoxTagContext = createContext<TagsBoxTagContextValue | null>(
  null
)

/** Tag parts are react-select components, so TagsBox reaches them through context */
export function useTagsBoxTagContext() {
  const context = useContext(TagsBoxTagContext)
  if (!context) {
    throw new Error('TagsBox tags must be rendered inside TagsBox')
  }
  return context
}
