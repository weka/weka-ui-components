import type { TagOption } from './tagsBoxTagContext'
import type { MultiValueGenericProps } from 'react-select'

import { useEffect, useRef, useState } from 'react'
import { components } from 'react-select'
import clsx from 'clsx'

import { EMPTY_STRING } from '#consts'
import Utils from '#utils'

import Tooltip from '../../Tooltip'
import { useTagsBoxTagContext } from './tagsBoxTagContext'

const RESIZE_EVENT = 'resize'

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
    const measure = () => {
      const label = labelRef.current?.firstElementChild
      setIsTruncated(
        label instanceof HTMLElement && Utils.isEllipsisActive(label)
      )
    }
    measure()
    window.addEventListener(RESIZE_EVENT, measure)
    return () => window.removeEventListener(RESIZE_EVENT, measure)
  }, [tag])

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
        // react-select prevents the default of mousedown on its control,
        // which would cancel the click that starts editing
        onMouseDown={
          isEditable ? (event) => event.stopPropagation() : undefined
        }
      >
        <components.MultiValueLabel {...props} />
      </div>
    </Tooltip>
  )
}

export default TagsBoxTagLabel
