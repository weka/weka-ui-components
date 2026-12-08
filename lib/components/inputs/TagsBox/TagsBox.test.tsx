import type { TagsBoxProps } from './TagsBox'

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EMPTY_STRING, EVENT_KEYS } from '#consts'
import Utils from '#utils'

import TagsBox from './TagsBox'
import { TAG_SEPARATOR } from './tagsBoxUtils'

const TAG_ALPHA = 'alpha'
const TAG_BETA = 'beta'
const TAG_GAMMA = 'gamma'
const TAG_DELTA = 'delta'
const TAG_EPSILON = 'epsilon'
const TAG_BETA_EDITED = 'BETA'
const TAG_ALPHA_EDITED = 'ALPHA'
const TAG_SHORT = 'b'
const TAG_PLUS_DELTA = '+delta'
const TOO_SHORT_TEXT = 'Too short'
const TAGS = [TAG_ALPHA, TAG_BETA, TAG_GAMMA]
const SPACES = '  '
const MARKDOWN_LINK = '[link](https://example.com)'

function isLongerThanTwo(tags: string[]) {
  return tags.filter((tag) => tag.length > 2)
}

function startsWithPlus(tags: string[]) {
  return tags.filter((tag) => tag.startsWith('+'))
}

function renderTagsBox(props: Partial<TagsBoxProps> = {}) {
  const onChange = vi.fn()
  const element = (extraProps: Partial<TagsBoxProps> = {}) => (
    <TagsBox
      label='Tags'
      onChange={onChange}
      value={TAGS}
      {...props}
      {...extraProps}
    />
  )
  const { rerender } = render(element())
  return {
    onChange,
    input: screen.getByRole('combobox', { hidden: true }),
    rerenderWith: (extraProps: Partial<TagsBoxProps>) =>
      rerender(element(extraProps))
  }
}

function typeAndPress(
  input: HTMLElement,
  text: string,
  key: string = EVENT_KEYS.ENTER
) {
  fireEvent.change(input, { target: { value: text } })
  fireEvent.keyDown(input, { key })
}

const TOOLTIP_DELAY_MS = 600

class ResizeObserverStub {
  static readonly instances: ResizeObserverStub[] = []

  observed: Element[] = []

  constructor(private readonly callback: () => void) {
    ResizeObserverStub.instances.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  unobserve() {
    this.observed = []
  }

  disconnect() {
    this.observed = []
  }

  trigger() {
    this.callback()
  }
}

function waitForTooltipDelay() {
  return new Promise((resolve) => {
    setTimeout(resolve, TOOLTIP_DELAY_MS)
  })
}

describe('TagsBox', () => {
  afterEach(cleanup)

  it('adds a typed tag on Enter', () => {
    const { onChange, input } = renderTagsBox()

    typeAndPress(input, TAG_DELTA)

    expect(onChange).toHaveBeenCalledWith([...TAGS, TAG_DELTA])
  })

  it('shows the tag tooltip on hover', async () => {
    renderTagsBox({ getTagTooltip: (tag) => `About ${tag}` })

    fireEvent.mouseOver(screen.getByText(TAG_BETA))

    expect(
      await screen.findByText(`About ${TAG_BETA}`, {}, { timeout: 2000 })
    ).toBeTruthy()
  })

  it('shows a tooltip string as plain text, not Markdown', async () => {
    renderTagsBox({ getTagTooltip: () => MARKDOWN_LINK })

    fireEvent.mouseOver(screen.getByText(TAG_BETA))

    expect(
      await screen.findByText(MARKDOWN_LINK, {}, { timeout: 2000 })
    ).toBeTruthy()
    expect(document.querySelector('a[href="https://example.com"]')).toBeNull()
  })

  it('keeps invalid typed text on Tab and explains why', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: isLongerThanTwo
    })

    typeAndPress(input, TAG_SHORT, EVENT_KEYS.TAB)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_SHORT)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('shows no tooltip by default for a tag that fits', async () => {
    renderTagsBox()

    fireEvent.mouseOver(screen.getByText(TAG_BETA))
    await waitForTooltipDelay()

    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('commits typed text when its preview is clicked', () => {
    const { onChange, input } = renderTagsBox()

    fireEvent.change(input, { target: { value: TAG_DELTA } })
    fireEvent.click(screen.getByText(`'${TAG_DELTA}'`))

    expect(onChange).toHaveBeenCalledWith([...TAGS, TAG_DELTA])
  })

  it('rejects pasted tags when any of them is invalid', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: 'Tags start with +',
      tagsValidation: startsWithPlus
    })

    typeAndPress(input, `${TAG_PLUS_DELTA},${TAG_EPSILON}`)

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText(/Tags start with \+/)).toBeTruthy()
  })

  it('rejects typed text that a validator limiting the count would drop', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: (tags) => tags.slice(0, TAGS.length)
    })

    typeAndPress(input, TAG_DELTA)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_DELTA)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('trims pasted comma-separated tags', () => {
    const { onChange, input } = renderTagsBox()

    typeAndPress(input, `${TAG_DELTA}, ${TAG_EPSILON}`)

    expect(onChange).toHaveBeenCalledWith([...TAGS, TAG_DELTA, TAG_EPSILON])
  })

  it('accepts valid tags after a leading comma', () => {
    const { onChange, input } = renderTagsBox({
      tagsValidation: startsWithPlus
    })

    typeAndPress(input, `${TAG_SEPARATOR}${TAG_PLUS_DELTA}`)

    expect(onChange).toHaveBeenCalledWith([TAG_PLUS_DELTA])
  })

  it('does not commit the text an input method is composing', () => {
    const { onChange, input } = renderTagsBox()

    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: TAG_DELTA } })
    fireEvent.keyDown(input, { key: EVENT_KEYS.ENTER, isComposing: true })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows a repeated tag once and removes it with its copies', () => {
    const { onChange } = renderTagsBox({
      value: [TAG_ALPHA, TAG_BETA, TAG_BETA]
    })

    fireEvent.click(screen.getByLabelText(`Remove ${TAG_BETA}`))

    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA])
  })

  it('renders no menu once typed text is committed', () => {
    const { input } = renderTagsBox()

    fireEvent.change(input, { target: { value: TAG_DELTA } })
    const optionsWhileTyping = screen.queryAllByRole('option')
    fireEvent.keyDown(input, { key: EVENT_KEYS.ENTER })

    expect(optionsWhileTyping).toHaveLength(1)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.queryByRole('option')).toBeNull()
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

    fireEvent.click(screen.getByText(TAG_BETA))

    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText(TAG_BETA)).toBeTruthy()
  })

  it('moves a clicked tag into the input', async () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))

    await waitFor(() => expect(input).toHaveProperty('value', TAG_BETA))
    expect(screen.queryByText(TAG_BETA)).toBeNull()
  })

  it('puts the edited tag back in its place', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_BETA_EDITED)

    expect(onChange).toHaveBeenCalledWith([
      TAG_ALPHA,
      TAG_BETA_EDITED,
      TAG_GAMMA
    ])
  })

  it('keeps the tag unchanged when editing is canceled with Escape', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_BETA_EDITED, EVENT_KEYS.ESCAPE)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText(TAG_BETA)).toBeTruthy()
  })

  it('removes the tag when its text is cleared and committed', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, EMPTY_STRING)

    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA, TAG_GAMMA])
  })

  it.each([TAG_SEPARATOR, EVENT_KEYS.TAB, EVENT_KEYS.ENTER])(
    'keeps the tag when only spaces are committed in its text with %s',
    (key) => {
      const { onChange, input } = renderTagsBox({ isEditable: true })

      fireEvent.click(screen.getByText(TAG_BETA))
      typeAndPress(input, SPACES, key)

      expect(onChange).not.toHaveBeenCalled()
    }
  )

  it('switches the edit to another clicked tag', async () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_ALPHA))
    const isFocusMoved = fireEvent.mouseDown(screen.getByText(TAG_BETA))
    fireEvent.click(screen.getByText(TAG_BETA))

    expect(isFocusMoved).toBe(false)
    await waitFor(() => expect(input).toHaveProperty('value', TAG_BETA))
    expect(screen.getByText(TAG_ALPHA)).toBeTruthy()
  })

  it('commits changed text before switching to another clicked tag', async () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_ALPHA))
    fireEvent.change(input, { target: { value: TAG_ALPHA_EDITED } })
    fireEvent.click(screen.getByText(TAG_BETA))

    expect(onChange).toHaveBeenCalledWith([
      TAG_ALPHA_EDITED,
      TAG_BETA,
      TAG_GAMMA
    ])
    await waitFor(() => expect(input).toHaveProperty('value', TAG_BETA))
  })

  it('adds text typed outside an edit before editing a clicked tag', async () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.change(input, { target: { value: TAG_DELTA } })
    fireEvent.click(screen.getByText(TAG_BETA))

    expect(onChange).toHaveBeenCalledWith([...TAGS, TAG_DELTA])
    await waitFor(() => expect(input).toHaveProperty('value', TAG_BETA))
  })

  it('stays on the edited tag when its changed text is invalid', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.click(screen.getByText(TAG_ALPHA))
    fireEvent.change(input, { target: { value: TAG_SHORT } })
    fireEvent.click(screen.getByText(TAG_BETA))

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_SHORT)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('lets a tap on a tag start editing', () => {
    renderTagsBox({ isEditable: true })

    const isTapKept = fireEvent.touchEnd(screen.getByText(TAG_BETA))

    expect(isTapKept).toBe(true)
  })

  it('keeps the tag when a comma is typed in its emptied text', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, EMPTY_STRING, TAG_SEPARATOR)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps an invalid edit in the input and explains why', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_SHORT)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_SHORT)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('puts the edited tag back in its place when committed with Tab', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_BETA_EDITED, EVENT_KEYS.TAB)

    expect(onChange).toHaveBeenCalledWith([
      TAG_ALPHA,
      TAG_BETA_EDITED,
      TAG_GAMMA
    ])
  })

  it('moves the focus on when an edit is committed with Tab', () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.change(input, { target: { value: TAG_BETA_EDITED } })
    const isTabKept = fireEvent.keyDown(input, { key: EVENT_KEYS.TAB })

    expect(isTabKept).toBe(true)
  })

  it('keeps the focus when an invalid edit is committed with Tab', () => {
    const { input } = renderTagsBox({
      isEditable: true,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.change(input, { target: { value: TAG_SHORT } })
    const isTabKept = fireEvent.keyDown(input, { key: EVENT_KEYS.TAB })

    expect(isTabKept).toBe(false)
  })

  it('keeps an invalid edit committed with Tab and explains why', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_SHORT, EVENT_KEYS.TAB)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_SHORT)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('merges an edit that matches another tag when committed with Tab', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_ALPHA, EVENT_KEYS.TAB)

    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA, TAG_GAMMA])
  })

  it('starts editing a tag from the keyboard', async () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    const tag = screen.getByRole('button', { name: `Edit ${TAG_BETA}` })
    fireEvent.keyDown(tag, { key: EVENT_KEYS.BACKSPACE })
    fireEvent.keyDown(tag, { key: EVENT_KEYS.ENTER })

    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => expect(input).toHaveProperty('value', TAG_BETA))
  })

  it('keeps invalid text when its create option is chosen', () => {
    const { onChange, input } = renderTagsBox({
      invalidTagText: TOO_SHORT_TEXT,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.change(input, { target: { value: TAG_SHORT } })
    fireEvent.click(screen.getByRole('option'))

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', TAG_SHORT)
    expect(screen.getByText(new RegExp(TOO_SHORT_TEXT))).toBeTruthy()
  })

  it('renders no menu once an edit is committed', () => {
    const { input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_BETA_EDITED)

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.queryByRole('option')).toBeNull()
  })

  it('does not remove other tags on Backspace in an emptied edit', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, EMPTY_STRING, EVENT_KEYS.BACKSPACE)

    expect(onChange).not.toHaveBeenCalled()
  })

})

describe('TagsBox editing focus and keyboard navigation', () => {
  afterEach(cleanup)

  it('commits a valid edit when the field loses focus', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.change(input, { target: { value: TAG_BETA_EDITED } })
    fireEvent.blur(input)

    expect(onChange).toHaveBeenCalledWith([
      TAG_ALPHA,
      TAG_BETA_EDITED,
      TAG_GAMMA
    ])
    expect(input).toHaveProperty('value', EMPTY_STRING)
  })

  it('drops an invalid edit when the field loses focus', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      tagsValidation: isLongerThanTwo
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.change(input, { target: { value: TAG_SHORT } })
    fireEvent.blur(input)

    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText(TAG_BETA)).toBeTruthy()
    expect(screen.queryByText(/Invalid value/)).toBeNull()
  })

  it('does not report a change when an unchanged edit loses focus', () => {
    const { onChange, input } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.blur(input)

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText(TAG_BETA)).toBeTruthy()
  })

  it('makes only one tag a Tab stop', () => {
    renderTagsBox({ isEditable: true })

    const tabIndexes = screen
      .getAllByRole('button', { name: /^Edit / })
      .map((tag) => tag.tabIndex)

    expect(tabIndexes).toEqual([0, -1, -1])
  })

  it('moves between tags with the arrow keys', () => {
    renderTagsBox({ isEditable: true })
    const alpha = screen.getByRole('button', { name: `Edit ${TAG_ALPHA}` })
    const beta = screen.getByRole('button', { name: `Edit ${TAG_BETA}` })

    alpha.focus()
    fireEvent.keyDown(alpha, { key: EVENT_KEYS.ARROW_RIGHT })
    expect(document.activeElement).toBe(beta)
    expect(beta.tabIndex).toBe(0)
    expect(alpha.tabIndex).toBe(-1)

    fireEvent.keyDown(beta, { key: EVENT_KEYS.ARROW_LEFT })
    expect(document.activeElement).toBe(alpha)
  })

  it('stays on the first and last tags at the ends', () => {
    renderTagsBox({ isEditable: true })
    const alpha = screen.getByRole('button', { name: `Edit ${TAG_ALPHA}` })

    alpha.focus()
    fireEvent.keyDown(alpha, { key: EVENT_KEYS.ARROW_LEFT })

    expect(document.activeElement).toBe(alpha)
  })
})

describe('TagsBox editing in a disabled field and with repeated tags', () => {
  afterEach(cleanup)

  it('does not edit tags of a disabled field', () => {
    const { input } = renderTagsBox({ isEditable: true, disabled: true })

    fireEvent.click(screen.getByText(TAG_BETA))

    expect(input).toHaveProperty('value', EMPTY_STRING)
  })

  it('cancels editing and shows the tag when the field becomes disabled', () => {
    const { input, rerenderWith } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    rerenderWith({ disabled: true })

    expect(input).toHaveProperty('value', EMPTY_STRING)
    expect(screen.getByText(TAG_BETA)).toBeTruthy()
  })

  it('edits a repeated tag as one tag', () => {
    const { onChange, input } = renderTagsBox({
      isEditable: true,
      value: [TAG_ALPHA, TAG_BETA, TAG_BETA]
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    typeAndPress(input, TAG_BETA_EDITED)

    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA, TAG_BETA_EDITED])
  })

  it('stops editing when the edited tag is removed from the value', () => {
    const { onChange, input, rerenderWith } = renderTagsBox({
      isEditable: true
    })

    fireEvent.click(screen.getByText(TAG_BETA))
    rerenderWith({ value: [TAG_ALPHA, TAG_GAMMA] })
    const textAfterRemoval = (input as HTMLInputElement).value
    typeAndPress(input, TAG_DELTA)

    expect(textAfterRemoval).toBe(EMPTY_STRING)
    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA, TAG_GAMMA, TAG_DELTA])
  })

  it('keeps the edited tag when another tag is removed', () => {
    const { onChange } = renderTagsBox({ isEditable: true })

    fireEvent.click(screen.getByText(TAG_BETA))
    fireEvent.click(screen.getByLabelText(`Remove ${TAG_GAMMA}`))

    expect(onChange).toHaveBeenCalledWith([TAG_ALPHA, TAG_BETA])
  })
})

describe('TagsBox tag truncation', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    ResizeObserverStub.instances.length = 0
  })

  it('observes the tag labels in the document after a tag starts to be cut off', () => {
    vi.stubGlobal('ResizeObserver', ResizeObserverStub)
    const isEllipsisActive = vi
      .spyOn(Utils, 'isEllipsisActive')
      .mockReturnValue(false)
    renderTagsBox()

    isEllipsisActive.mockReturnValue(true)
    act(() => {
      ResizeObserverStub.instances.forEach((observer) => observer.trigger())
    })

    const observedLabels = ResizeObserverStub.instances.flatMap(
      (observer) => observer.observed
    )
    expect(observedLabels).toHaveLength(TAGS.length)
    expect(observedLabels.every((label) => label.isConnected)).toBe(true)
  })
})
