import type { KeyboardEvent, MouseEvent, ReactElement } from 'react'
import type {
  ActionMeta,
  InputActionMeta,
  MenuPosition,
  MultiValue,
  SelectInstance
} from 'react-select'
import type { TagOption, TagsBoxTagContextValue } from './tagsBoxTagContext'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CreatableSelect from 'react-select/creatable'
import { FormControl } from '@mui/material'
import clsx from 'clsx'
import { EMPTY_STRING, EVENT_KEYS } from '#consts'
import svgs from '#svgs'
import Utils from '#utils'

import { useHighlightInput } from '#hooks'

import Tooltip from '../../Tooltip'

import { insertTags, splitTags, TAG_SEPARATOR } from './tagsBoxUtils'
import { TagsBoxTagContext } from './tagsBoxTagContext'
import TagsBoxTagLabel from './TagsBoxTagLabel'

import './tagsBox.scss'

const { Info } = svgs

const SELECT_COMPONENTS = {
  DropdownIndicator: null,
  MultiValueLabel: TagsBoxTagLabel
}

const INPUT_ACTIONS = {
  INPUT_BLUR: 'input-blur',
  MENU_CLOSE: 'menu-close',
  SET_VALUE: 'set-value'
} as const

const SELECT_ACTIONS = {
  CLEAR: 'clear',
  CREATE_OPTION: 'create-option'
} as const

export interface TagsBoxProps {
  onChange: (newVal: any) => void
  value: any
  wrapperClass?: string
  warning?: string
  isRequired?: boolean
  /**
   * Returns the tags it accepts, unchanged. Typed text is rejected when any of
   * its tags is missing from the result, which is given the whole new list
   */
  tagsValidation?: (val: string[]) => string[]
  placeholder?: string | number
  label: string | ReactElement
  error?: any
  info?: any
  invalidTagText?: string
  disabled?: boolean
  isClearable?: boolean
  menuPortalTarget?: HTMLElement
  menuPosition?: MenuPosition
  expandInputOnFocus?: boolean
  isHighlighted?: boolean
  isScrolledInto?: boolean
  /**
   * Tooltip shown when hovering a tag; a string is shown as plain text.
   * Without it, a tag shows its text as a tooltip only when the text is cut
   * off
   */
  getTagTooltip?: (tag: string) => ReactElement | string
  /**
   * Clicking a tag moves its text into the input for editing; committing puts
   * the edited tag back in its place. Leaving the field commits a valid edit
   * and drops an invalid one; Escape cancels
   */
  isEditable?: boolean
}

function TagsBox({
  label,
  onChange,
  value,
  error,
  placeholder,
  wrapperClass = EMPTY_STRING,
  tagsValidation = (val) => val,
  warning,
  isRequired,
  info,
  invalidTagText,
  disabled,
  isClearable,
  expandInputOnFocus = true,
  isHighlighted,
  isScrolledInto,
  getTagTooltip,
  isEditable = false,
  ...rest
}: TagsBoxProps) {
  const tags = Array.from(new Set<string>(value ?? []))
  const [editValue, setEditValue] = useState(EMPTY_STRING)
  const [editValueError, setEditErrorValue] = useState(false)
  const [editedTag, setEditedTag] = useState<string | null>(null)
  const [focusedTag, setFocusedTag] = useState<string | null>(null)
  const tagsBoxRef = useRef<HTMLInputElement | null>(null)
  const selectRef = useRef<SelectInstance<TagOption, true>>(null)
  const highlighted = useHighlightInput({
    inputRef: tagsBoxRef,
    isHighlighted,
    isScrolledInto
  })

  const editedIndex = editedTag === null ? -1 : tags.indexOf(editedTag)
  const visibleTags = tags.filter((_, index) => index !== editedIndex)
  const displayValue = visibleTags.map((tag) => Utils.formatOption(tag))

  useEffect(() => {
    if (editValueError) {
      setEditErrorValue(false)
    }
  }, [editValue])

  useEffect(() => {
    if (disabled) {
      stopEditing()
    }
  }, [disabled])

  useEffect(() => {
    if (editedTag !== null && editedIndex === -1) {
      stopEditing()
    }
  }, [editedTag, editedIndex])

  useEffect(() => {
    if (editedTag !== null) {
      selectRef.current?.focus()
      selectRef.current?.openMenu('first')
    }
  }, [editedTag])

  const wrapperClasses = clsx({
    [wrapperClass]: true,
    'tagsbox-wrapper': true,
    'has-error': !!error,
    'expand-input-on-focus': expandInputOnFocus,
    'is-highlighted': highlighted
  })

  function stopEditing() {
    setEditedTag(null)
    setEditValue(EMPTY_STRING)
  }

  function commitEditValue() {
    const inputTags = splitTags(editValue)
    if (Utils.isEmpty(inputTags)) {
      stopEditing()
      return true
    }
    const newTags =
      editedIndex === -1
        ? insertTags(tags, editValue, tags.length)
        : insertTags(tags, editValue, editedIndex, 1)
    const validTags = tagsValidation(newTags)
    if (!inputTags.every((tag) => validTags.includes(tag))) {
      setEditErrorValue(true)
      return false
    }
    onChange(validTags)
    stopEditing()
    return true
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) {
      return
    }
    if (event.key === EVENT_KEYS.ESCAPE && editedTag !== null) {
      event.preventDefault()
      event.stopPropagation()
      stopEditing()
      return
    }
    const isCommitKey =
      event.key === TAG_SEPARATOR || event.key === EVENT_KEYS.ENTER
    const isTab = event.key === EVENT_KEYS.TAB && !event.shiftKey
    if (!isCommitKey && !isTab) {
      return
    }
    const hasTags = !Utils.isEmpty(splitTags(editValue))
    if (isTab && !hasTags) {
      return
    }
    if (hasTags) {
      const isCommitted = commitEditValue()
      // Tab moves the focus on once the tags are committed; a rejected tag
      // stays in the input with its error
      if (!isTab || !isCommitted) {
        event.preventDefault()
      }
      return
    }
    if (event.key === TAG_SEPARATOR) {
      event.preventDefault()
      return
    }
    if (editedTag !== null && editValue === EMPTY_STRING) {
      event.preventDefault()
      onChange(tags.filter((_, index) => index !== editedIndex))
      stopEditing()
    }
  }

  function onMouseClick(event: MouseEvent) {
    event.stopPropagation()
    commitEditValue()
  }

  function onInputChange(newValue: string, { action }: InputActionMeta) {
    // react-select empties the input after it creates an option. Committing
    // already empties it when the tags are valid, and invalid text must stay.
    // closeMenuOnSelect is off for the same reason: closing would empty it too
    if (action === INPUT_ACTIONS.SET_VALUE) {
      return
    }
    if (editedTag !== null) {
      if (action === INPUT_ACTIONS.INPUT_BLUR) {
        const isCommitted = editValue === editedTag || commitEditValue()
        if (!isCommitted) {
          setEditErrorValue(false)
        }
        stopEditing()
        return
      }
      if (action === INPUT_ACTIONS.MENU_CLOSE) {
        return
      }
    }
    setEditValue(newValue)
  }

  function onChangeWrapper(
    newValue: MultiValue<TagOption>,
    { action, removedValue }: ActionMeta<TagOption>
  ) {
    if (action === SELECT_ACTIONS.CREATE_OPTION) {
      commitEditValue()
      return
    }
    if (action === SELECT_ACTIONS.CLEAR) {
      stopEditing()
      onChange([])
      return
    }
    if (removedValue) {
      const removedIndex = tags.indexOf(removedValue.label)
      onChange(tags.filter((_, index) => index !== removedIndex))
      return
    }
    onChange(newValue.map((val) => val.label))
  }

  function onTagEdit(tag: string) {
    const hasUncommittedText = editValue !== (editedTag ?? EMPTY_STRING)
    if (hasUncommittedText && !commitEditValue()) {
      return
    }
    setEditedTag(tag)
    setEditValue(tag)
  }

  const latestOnTagEdit = useRef(onTagEdit)
  useEffect(() => {
    latestOnTagEdit.current = onTagEdit
  })
  const stableOnTagEdit = useCallback(
    (tag: string) => latestOnTagEdit.current(tag),
    []
  )

  const tabStopTag =
    focusedTag !== null && visibleTags.includes(focusedTag)
      ? focusedTag
      : visibleTags[0]

  const tagContext = useMemo<TagsBoxTagContextValue>(
    () => ({
      getTagTooltip,
      tabStopTag,
      onTagEdit: stableOnTagEdit,
      isEditable: isEditable && !disabled,
      onTagFocus: setFocusedTag
    }),
    [getTagTooltip, isEditable, disabled, stableOnTagEdit, tabStopTag]
  )

  return (
    <FormControl
      ref={tagsBoxRef}
      className={wrapperClasses}
    >
      <span className='tags-label field-1-label-content'>
        {label}
        {isRequired ? <span className='required-star'>*</span> : null}
        {!!info && (
          <Tooltip data={info}>
            <Info />
          </Tooltip>
        )}
      </span>
      <TagsBoxTagContext.Provider value={tagContext}>
        <CreatableSelect<TagOption, true>
          ref={selectRef}
          {...rest}
          // While a tag is edited, Backspace in its emptied text would
          // remove the last tag
          backspaceRemovesValue={editedTag === null}
          // On touch devices react-select blurs the input after a selection,
          // and the blur would cancel an edit whose commit was rejected
          blurInputOnSelect={false}
          classNamePrefix='react-tagsbox'
          closeMenuOnSelect={false}
          components={SELECT_COMPONENTS}
          inputValue={editValue}
          isClearable={isClearable}
          isDisabled={disabled}
          isMulti
          noOptionsMessage={() => null}
          onChange={onChangeWrapper}
          onInputChange={onInputChange}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          tabSelectsValue={false}
          value={displayValue}
          formatCreateLabel={(userInput) => (
            <div
              className='tags-user-input-preview'
              onClick={onMouseClick}
            >
              {`'${userInput}'`}
              {editValueError ? (
                <span className='tags-invalid'>
                  {` - ${invalidTagText || 'Invalid value'}`}
                </span>
              ) : null}
            </div>
          )}
        />
      </TagsBoxTagContext.Provider>
      <span className='tags-box-error capitalize-first-letter'>
        {editValueError || error}
      </span>
      {value && !error && warning ? (
        <span className='tags-warning'>{warning}</span>
      ) : null}
    </FormControl>
  )
}

export default TagsBox
