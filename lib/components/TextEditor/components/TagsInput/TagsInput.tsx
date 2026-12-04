import { useEffect, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'

import { TagsBox } from '../../../inputs'
import { TAG_PREFIXES } from '../../consts'
import { useTextEditorContext } from '../../context'

import './tagsInput.scss'

interface TagsInputProps {
  wrapperClass?: string
  addToUrl?: boolean
}

const DISABLE_SYNTAX_CHECK_KEY = 'tags'
const MIN_TAG_LENGTH = 2
const INVALID_TAG_TEXT = `A tag must start with "${TAG_PREFIXES.INCLUDE}" or "${TAG_PREFIXES.EXCLUDE}" and be ${MIN_TAG_LENGTH} or more characters long`

function isValidTag(tag: string) {
  return (
    tag.length >= MIN_TAG_LENGTH &&
    (tag.startsWith(TAG_PREFIXES.INCLUDE) ||
      tag.startsWith(TAG_PREFIXES.EXCLUDE))
  )
}

function getTagTooltip(tag: string) {
  const text = tag.slice(1)
  return tag.startsWith(TAG_PREFIXES.INCLUDE)
    ? `Show only lines that contain "${text}"`
    : `Hide lines that contain "${text}"`
}

function TagsInput({ wrapperClass, addToUrl }: TagsInputProps) {
  const {
    value: { tags },
    setTextEditorContext
  } = useTextEditorContext('TagsInput')

  const navigate = useNavigate()

  useLayoutEffect(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const initialTags = Array.from(
      new Set(searchParams.getAll('tags').filter(isValidTag))
    )
    if (initialTags.length > 0) {
      setTextEditorContext((prev) => ({ ...prev, tags: initialTags }))
    }
  }, [setTextEditorContext])

  useEffect(() => {
    if (addToUrl) {
      const newSearchParams = new URLSearchParams(window.location.search)
      newSearchParams.delete('tags')

      tags?.forEach((tag) => {
        newSearchParams.append('tags', tag)
      })

      navigate(`?${newSearchParams.toString()}`, { replace: true })
    }
  }, [tags, addToUrl, navigate])

  useEffect(() => {
    setTextEditorContext((prev) => {
      const newDisableSyntaxCheck = new Set(prev.shouldDisableSyntaxCheck)
      if (tags && tags.length > 0) {
        newDisableSyntaxCheck.add(DISABLE_SYNTAX_CHECK_KEY)
      } else {
        newDisableSyntaxCheck.delete(DISABLE_SYNTAX_CHECK_KEY)
      }

      return { ...prev, shouldDisableSyntaxCheck: newDisableSyntaxCheck }
    })
  }, [setTextEditorContext, tags])

  return (
    <TagsBox
      getTagTooltip={getTagTooltip}
      info='Start a tag with "+" to show only lines that contain it, or "-" to hide them. Click a tag to edit it'
      invalidTagText={INVALID_TAG_TEXT}
      isEditable
      label='Tags'
      placeholder='Add a tag'
      tagsValidation={(tags) => tags.filter(isValidTag)}
      value={tags}
      wrapperClass={clsx('text-editor-tags-input', wrapperClass)}
      onChange={(newTags) =>
        setTextEditorContext((prev) => ({ ...prev, tags: newTags }))
      }
    />
  )
}

export default TagsInput
