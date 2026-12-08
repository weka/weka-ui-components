import type { TagOption } from './tagsBoxTagContext'
import type { KeyboardEvent, SyntheticEvent } from 'react'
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

/**
 * Shows the tag's tooltip and starts editing the tag on click. Without a
 * custom tooltip, the tag text is shown only when it is cut off
 */
function TagsBoxTagLabel(
  props: Readonly<MultiValueGenericProps<TagOption, true>>
) {
  const { data } = props
  const { getTagTooltip, isEditable, onTagEdit } = useTagsBoxTagContext()
  const tag = data.label
  const labelRef = useRef<HTMLDivElement | null>(null)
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
  }, [tag, isTruncated])

  const truncatedTagTooltip = isTruncated ? tag : EMPTY_STRING
  const tooltipData = getTagTooltip ? getTagTooltip(tag) : truncatedTagTooltip
  // Tooltip renders strings as Markdown, but tags are typed or come from the
  // URL, so a tag like `[x](https://…)` would become a live link
  const tooltip =
    typeof tooltipData === 'string' && tooltipData ? (
      <span>{tooltipData}</span>
    ) : (
      tooltipData
    )

  return (
    <Tooltip data={tooltip}>
      <div
        ref={labelRef}
        className={clsx('tags-box-tag-label', isEditable && 'is-editable')}
        onClick={isEditable ? () => onTagEdit(tag) : undefined}
        {...(isEditable && {
          role: 'button',
          tabIndex: 0,
          'aria-label': `Edit ${tag}`,
          onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
            // Keys pressed on a tag must not reach react-select, which would
            // treat Backspace as removing the last tag
            event.stopPropagation()
            if (
              event.key === EVENT_KEYS.ENTER ||
              event.key === EVENT_KEYS.SPACE
            ) {
              event.preventDefault()
              onTagEdit(tag)
            }
          }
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
