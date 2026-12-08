import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { EMPTY_STRING } from '#consts'

import { TextEditorProvider } from '../../context'
import TagsInput from './TagsInput'

const TOOLTIP_TIMEOUT = { timeout: 2000 }
const TAG_INCLUDE_ERROR = '+error'
const TAG_EXCLUDE_DEBUG = '-debug'
const TAG_INCLUDE_WARNING = '+warning'
const TAG_INCLUDE_WARN = '+warn'

function renderTagsInput() {
  render(
    <MemoryRouter>
      <TextEditorProvider>
        <TagsInput />
      </TextEditorProvider>
    </MemoryRouter>
  )
  return screen.getByRole('combobox')
}

function addTag(input: HTMLElement, tag: string) {
  fireEvent.change(input, { target: { value: tag } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

describe('TagsInput', () => {
  afterEach(() => {
    cleanup()
    window.history.replaceState(null, EMPTY_STRING, '/')
  })

  it('explains that a "+" tag shows matching lines', async () => {
    const input = renderTagsInput()

    addTag(input, TAG_INCLUDE_ERROR)
    fireEvent.mouseOver(screen.getByText(TAG_INCLUDE_ERROR))

    expect(
      await screen.findByText(
        'Show only lines that contain "error"',
        {},
        TOOLTIP_TIMEOUT
      )
    ).toBeTruthy()
  })

  it('explains that a "-" tag hides matching lines', async () => {
    const input = renderTagsInput()

    addTag(input, TAG_EXCLUDE_DEBUG)
    fireEvent.mouseOver(screen.getByText(TAG_EXCLUDE_DEBUG))

    expect(
      await screen.findByText(
        'Hide lines that contain "debug"',
        {},
        TOOLTIP_TIMEOUT
      )
    ).toBeTruthy()
  })

  it('rejects a tag without a "+" or "-" prefix', () => {
    const input = renderTagsInput()

    addTag(input, 'error')

    expect(input).toHaveProperty('value', 'error')
    expect(screen.getByText(/A tag must start with/)).toBeTruthy()
  })

  it('edits a tag in place', () => {
    const input = renderTagsInput()
    addTag(input, TAG_INCLUDE_ERROR)
    addTag(input, TAG_EXCLUDE_DEBUG)

    fireEvent.click(screen.getByText(TAG_INCLUDE_ERROR))
    addTag(input, TAG_INCLUDE_WARNING)

    const tagLabels = screen
      .getAllByRole('button', { name: /^Edit / })
      .map((tag) => tag.textContent)
    expect(tagLabels).toEqual([TAG_INCLUDE_WARNING, TAG_EXCLUDE_DEBUG])
  })

  it('ignores invalid and repeated tags from the URL', () => {
    window.history.replaceState(
      null,
      EMPTY_STRING,
      '/?tags=error&tags=%2Bwarn&tags=%2Bwarn'
    )

    renderTagsInput()

    expect(screen.getAllByText(TAG_INCLUDE_WARN)).toHaveLength(1)
    expect(screen.queryByText('error')).toBeNull()
  })
})
