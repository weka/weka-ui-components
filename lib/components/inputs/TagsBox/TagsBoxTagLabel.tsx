import type { TagOption } from './tagsBoxTagContext'
import type {
  KeyboardEvent,
  ReactElement,
  RefObject,
  SyntheticEvent
} from 'react'
import type { MultiValueGenericProps } from 'react-select'

import { useEffect, useRef, useState } from 'react'
import { components } from 'react-select'
import clsx from 'clsx'

import { EMPTY_STRING, EVENT_KEYS } from '#consts'
import Utils from '#utils'

import Tooltip from '../../Tooltip'
import { useTagsBoxTagContext } from './tagsBoxTagContext'

function stopPropagation(event: SyntheticEvent) {
  event.stopPropagation()
}

function keepInputFocus(event: SyntheticEvent) {
  event.preventDefault()
  event.stopPropagation()
}

const EDITABLE_TAG_SELECTOR = '.tags-box-tag-label.is-editable'

// Read lazily: EVENT_KEYS is not yet defined when this module loads, because
// of an import cycle through #consts
function getArrowStep(key: string) {
  if (key === EVENT_KEYS.ARROW_LEFT) {
    return -1
  }
  return key === EVENT_KEYS.ARROW_RIGHT ? 1 : 0
}

function focusSiblingTag(current: HTMLElement, step: number) {
  const tags = Array.from(
    current.closest('.react-tagsbox__control')?.querySelectorAll<HTMLElement>(
      EDITABLE_TAG_SELECTOR
    ) ?? []
  )
  tags[tags.indexOf(current) + step]?.focus()
}

function useIsTruncated(
  labelRef: RefObject<HTMLDivElement | null>,
  tag: string
) {
  const [isTruncated, setIsTruncated] = useState(false)

  useEffect(() => {
    const label = labelRef.current?.firstElementChild
    const measure = () =>
      setIsTruncated(
        label instanceof HTMLElement && Utils.isEllipsisActive(label)
      )
    measure()
    const resizeObserver = new ResizeObserver(measure)
    if (label) {
      resizeObserver.observe(label)
    }
    return () => resizeObserver.disconnect()
  }, [labelRef, tag, isTruncated])

  return isTruncated
}

// Tooltip renders strings as Markdown, but tags are typed or come from the
// URL, so a tag like `[x](https://…)` would become a live link
function toPlainTextTooltip(data: ReactElement | string) {
  return typeof data === 'string' && data ? <span>{data}</span> : data
}

function handleTagKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  startEditing: () => void
) {
  // Keys pressed on a tag must not reach react-select, which would treat
  // Backspace as removing the last tag
  event.stopPropagation()
  const step = getArrowStep(event.key)
  if (step) {
    event.preventDefault()
    focusSiblingTag(event.currentTarget, step)
    return
  }
  if (event.key === EVENT_KEYS.ENTER || event.key === EVENT_KEYS.SPACE) {
    event.preventDefault()
    startEditing()
  }
}

/**
 * Shows the tag's tooltip and starts editing the tag on click. Without a
 * custom tooltip, the tag text is shown only when it is cut off
 */
function TagsBoxTagLabel(
  props: Readonly<MultiValueGenericProps<TagOption, true>>
) {
  const { data } = props
  const { getTagTooltip, isEditable, onTagEdit, tabStopTag, onTagFocus } =
    useTagsBoxTagContext()
  const tag = data.label
  const labelRef = useRef<HTMLDivElement | null>(null)
  const isTruncated = useIsTruncated(labelRef, tag)

  const truncatedTagTooltip = isTruncated ? tag : EMPTY_STRING
  const tooltip = toPlainTextTooltip(
    getTagTooltip ? getTagTooltip(tag) : truncatedTagTooltip
  )

  return (
    <Tooltip data={tooltip}>
      <div
        ref={labelRef}
        className={clsx('tags-box-tag-label', isEditable && 'is-editable')}
        onClick={isEditable ? () => onTagEdit(tag) : undefined}
        {...(isEditable && {
          role: 'button',
          tabIndex: tag === tabStopTag ? 0 : -1,
          'aria-label': `Edit ${tag}`,
          onFocus: () => onTagFocus(tag),
          onKeyDown: (event: KeyboardEvent<HTMLDivElement>) =>
            handleTagKeyDown(event, () => onTagEdit(tag))
        })}
        // react-select prevents the default of mousedown and touchend on its
        // control, which would cancel the click or tap that starts editing.
        // Keeping the focus in the input on mousedown stops a blur from
        // canceling another tag's edit and moving this tag before the click
        onMouseDown={isEditable ? keepInputFocus : undefined}
        onTouchEnd={isEditable ? stopPropagation : undefined}
      >
        <components.MultiValueLabel {...props} />
      </div>
    </Tooltip>
  )
}

export default TagsBoxTagLabel
