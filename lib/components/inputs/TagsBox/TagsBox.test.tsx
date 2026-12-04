import type { TagsBoxProps } from './TagsBox'

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EMPTY_STRING } from '#consts'

import TagsBox from './TagsBox'

const TAGS = ['alpha', 'beta', 'gamma']

function renderTagsBox(props: Partial<TagsBoxProps> = {}) {
  const onChange = vi.fn()
  render(
    <TagsBox
      label='Tags'
      onChange={onChange}
      value={TAGS}
      {...props}
    />
  )
  return { onChange, input: screen.getByRole('combobox', { hidden: true }) }
}

function typeAndPress(input: HTMLElement, text: string, key = 'Enter') {
  fireEvent.change(input, { target: { value: text } })
  fireEvent.keyDown(input, { key })
}

const TOOLTIP_DELAY_MS = 600

function waitForTooltipDelay() {
  return new Promise((resolve) => {
    setTimeout(resolve, TOOLTIP_DELAY_MS)
  })
}

describe('TagsBox', () => {
  afterEach(cleanup)

  it('adds a typed tag on Enter', () => {
    const { onChange, input } = renderTagsBox()

    typeAndPress(input, 'delta')

    expect(onChange).toHaveBeenCalledWith([...TAGS, 'delta'])
  })

  it('shows the tag tooltip on hover', async () => {
    renderTagsBox({ getTagTooltip: (tag) => `About ${tag}` })

    fireEvent.mouseOver(screen.getByText('beta'))

    expect(
      await screen.findByText('About beta', {}, { timeout: 2000 })
    ).toBeTruthy()
  })

  it('shows a tooltip string as plain text, not Markdown', async () => {
    renderTagsBox({ getTagTooltip: () => '[link](https://example.com)' })

    fireEvent.mouseOver(screen.getByText('beta'))

    expect(
      await screen.findByText(
        '[link](https://example.com)',
        {},
        { timeout: 2000 }
      )
    ).toBeTruthy()
    expect(document.querySelector('a[href="https://example.com"]')).toBeNull()
  })

  it('keeps invalid typed text on Tab and explains why', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: 'Too short',
      tagsValidation: (tags) => tags.filter((tag) => tag.length > 2)
    })

    typeAndPress(input, 'b', 'Tab')

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', 'b')
    expect(screen.getByText(/Too short/)).toBeTruthy()
  })

  it('shows no tooltip by default for a tag that fits', async () => {
    renderTagsBox()

    fireEvent.mouseOver(screen.getByText('beta'))
    await waitForTooltipDelay()

    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('commits typed text when its preview is clicked', () => {
    const { onChange, input } = renderTagsBox()

    fireEvent.change(input, { target: { value: 'delta' } })
    fireEvent.click(screen.getByText("'delta'"))

    expect(onChange).toHaveBeenCalledWith([...TAGS, 'delta'])
  })

  it('rejects pasted tags when any of them is invalid', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: 'Tags start with +',
      tagsValidation: (tags) => tags.filter((tag) => tag.startsWith('+'))
    })

    typeAndPress(input, '+delta,epsilon')

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText(/Tags start with \+/)).toBeTruthy()
  })

  it('trims pasted comma-separated tags', () => {
    const { onChange, input } = renderTagsBox()

    typeAndPress(input, 'delta, epsilon')

    expect(onChange).toHaveBeenCalledWith([...TAGS, 'delta', 'epsilon'])
  })

  it('accepts valid tags after a leading comma', () => {
    const { onChange, input } = renderTagsBox({
      tagsValidation: (tags) => tags.filter((tag) => tag.startsWith('+'))
    })

    typeAndPress(input, ',+delta')

    expect(onChange).toHaveBeenCalledWith(['+delta'])
  })

  it('clears all tags', () => {
    const { onChange } = renderTagsBox({ isClearable: true })
    const clearButton = document.querySelector(
      '.react-tagsbox__clear-indicator'
    )
    if (!clearButton) {
      throw new Error('Clear button is not rendered')
    }

    fireEvent.mouseDown(clearButton, { button: 0 })

    expect(onChange).toHaveBeenCalledWith([])
  })
})

describe('TagsBox editing', () => {
  afterEach(cleanup)

  it('does not edit a clicked tag unless editable', () => {
    const { input } = renderTagsBox()

    fireEvent.click(screen.getByText('beta'))

    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText('beta')).toBeTruthy()
  })

  it('moves a clicked tag into the input', async () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))

    await waitFor(() => expect(input).toHaveProperty('value', 'beta'))
    expect(screen.queryByText('beta')).toBeNull()
  })

  it('puts the edited tag back in its place', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'BETA')

    expect(onChange).toHaveBeenCalledWith(['alpha', 'BETA', 'gamma'])
  })

  it('keeps the tag unchanged when editing is canceled with Escape', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'BETA', 'Escape')

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText('beta')).toBeTruthy()
  })

  it('removes the tag when its text is cleared and committed', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, EMPTY_STRING)

    expect(onChange).toHaveBeenCalledWith(['alpha', 'gamma'])
  })

  it('keeps the tag when only spaces are committed in its text', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, '  ', ',')
    typeAndPress(input, '  ', 'Tab')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('switches the edit to another clicked tag', async () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('alpha'))
    const isFocusMoved = fireEvent.mouseDown(screen.getByText('beta'))
    fireEvent.click(screen.getByText('beta'))

    expect(isFocusMoved).toBe(false)
    await waitFor(() => expect(input).toHaveProperty('value', 'beta'))
    expect(screen.getByText('alpha')).toBeTruthy()
  })

  it('lets a tap on a tag start editing', () => {
    renderTagsBox({ isEditable: true })

    const isTapKept = fireEvent.touchEnd(screen.getByText('beta'))

    expect(isTapKept).toBe(true)
  })

  it('keeps the tag when a comma is typed in its emptied text', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, EMPTY_STRING, ',')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps an invalid edit in the input and explains why', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      invalidTagText: 'Too short',
      tagsValidation: (tags) => tags.filter((tag) => tag.length > 2)
    })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'b')

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', 'b')
    expect(screen.getByText(/Too short/)).toBeTruthy()
  })

  it('puts the edited tag back in its place when committed with Tab', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'BETA', 'Tab')

    expect(onChange).toHaveBeenCalledWith(['alpha', 'BETA', 'gamma'])
  })

  it('keeps an invalid edit committed with Tab and explains why', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      invalidTagText: 'Too short',
      tagsValidation: (tags) => tags.filter((tag) => tag.length > 2)
    })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'b', 'Tab')

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', 'b')
    expect(screen.getByText(/Too short/)).toBeTruthy()
  })

  it('merges an edit that matches another tag when committed with Tab', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, 'alpha', 'Tab')

    expect(onChange).toHaveBeenCalledWith(['alpha', 'gamma'])
  })

  it('starts editing a tag from the keyboard', async () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    const tag = screen.getByRole('button', { name: 'Edit beta' })
    fireEvent.keyDown(tag, { key: 'Backspace' })
    fireEvent.keyDown(tag, { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => expect(input).toHaveProperty('value', 'beta'))
  })

  it('keeps invalid text when its create option is chosen', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: 'Too short',
      tagsValidation: (tags) => tags.filter((tag) => tag.length > 2)
    })

    fireEvent.change(input, { target: { value: 'b' } })
    const option = document.querySelector('.react-tagsbox__option')
    if (!option) {
      throw new Error('The create option is not rendered')
    }
    fireEvent.click(option)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', 'b')
    expect(screen.getByText(/Too short/)).toBeTruthy()
  })

  it('does not remove other tags on Backspace in an emptied edit', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    typeAndPress(input, EMPTY_STRING, 'Backspace')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('cancels editing when the field loses focus', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    fireEvent.change(input, { target: { value: 'BETA' } })
    fireEvent.blur(input)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText('beta')).toBeTruthy()
  })

  it('does not edit tags of a disabled field', () => {
    const { input } = renderTagsBox({ isEditable: true, disabled: true })

    fireEvent.click(screen.getByText('beta'))

    expect(input).toHaveProperty('value', EMPTY_STRING)
  })

  it('keeps the edited tag when another tag is removed', () => {
    const { onChange } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText('beta'))
    fireEvent.click(screen.getByLabelText('Remove gamma'))

    expect(onChange).toHaveBeenCalledWith(['alpha', 'beta'])
  })
})
