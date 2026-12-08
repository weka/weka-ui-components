import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DOM_EVENTS } from '#v2/utils/consts'

import {
  BLOCKED_GHOST_CLASS,
  COLUMN_IDS,
  COLUMN_WIDTH,
  columnCenterX,
  COLUMNS,
  DATA,
  dragHeader,
  FAR_AWAY,
  getGhost,
  getHeader,
  getHeaderOrder,
  GHOST_TESTID,
  mockColumnLayout,
  MOVABLE_HEADER_CLASS,
  moveMouse,
  ROW_ACTIONS,
  ROW_HEIGHT,
  TABLE_BOUNDS
} from './columnReorderTestUtils'
import { Table } from './Table'
import { COLUMN_ID_ATTR, ROW_ACTIONS_COLUMN_ID } from './tableConsts'

const { NAME, REGION, STATUS, OWNER } = COLUMN_IDS

const REORDER_ALL = {}
const LOCK_LAST = { lockedEnd: 1 }
const NEAR_RIGHT_EDGE = TABLE_BOUNDS.right - 10
const MAX_SCROLL_LEFT = 50
const MAX_FRAMES = 20
const SECONDARY_BUTTON = 2
const WHEEL_DELTA = 30
const PAGE_WIDTH = 40
const SCROLLED_PAST = 2 * COLUMN_WIDTH
const FRACTIONAL_WIDTH = 100.75
const STATUS_END_X = [NAME, REGION, STATUS].length * FRACTIONAL_WIDTH

const startDrag = (columnId: string) =>
  fireEvent.mouseDown(getHeader(columnId), {
    button: 0,
    clientX: columnCenterX(columnId)
  })

function mockScrollable(className: string) {
  const element = document.querySelector<HTMLElement>(`.${className}`)
  if (!element) {
    throw new Error(`.${className} not rendered`)
  }
  let scrollLeft = 0
  Object.defineProperty(element, 'getBoundingClientRect', {
    value: () => TABLE_BOUNDS
  })
  Object.defineProperty(element, 'scrollLeft', {
    get: () => scrollLeft,
    set: (value: number) => {
      scrollLeft = Math.min(Math.max(value, 0), MAX_SCROLL_LEFT)
    }
  })
  return element
}

const mockScrollableBody = () => mockScrollable('tableWrapper')

const ACTIONS_DRAWN = {
  left: TABLE_BOUNDS.right - COLUMN_WIDTH / 2,
  right: TABLE_BOUNDS.right
}

const ORDER_BESIDE_ROW_ACTIONS = [
  NAME,
  STATUS,
  OWNER,
  REGION,
  ROW_ACTIONS_COLUMN_ID
]

function mockHeaderRect(
  columnId: string,
  rect: { left: number; right: number }
) {
  const header = document.querySelector(
    `thead [${COLUMN_ID_ATTR}="${columnId}"]`
  )
  Object.defineProperty(header, 'getBoundingClientRect', { value: () => rect })
}

function mockAnimationFrames() {
  const frames: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
    frames.push(frame)
    return frames.length
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
  return {
    runAll: () => {
      act(() => {
        for (let i = 0; i < MAX_FRAMES && frames.length; i += 1) {
          frames.shift()?.(0)
        }
      })
      return frames.length
    }
  }
}

describe('Table column reorder locks', () => {
  mockColumnLayout()

  it('locks the pinned column when the columns before it are hidden', () => {
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        initialColumnVisibility={{ [NAME]: false }}
        pinFirstColumn
      />
    )

    expect(getHeader(REGION)).not.toHaveClass(MOVABLE_HEADER_CLASS)
    expect(getHeader(STATUS)).toHaveClass(MOVABLE_HEADER_CLASS)
  })

  it('keeps the current order when hiding the pinned column moves the pin', () => {
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        initialColumnOrder={[NAME, STATUS, REGION, OWNER]}
        initialColumnVisibility={{ [NAME]: false }}
        pinFirstColumn
      />
    )

    expect(getHeaderOrder()).toEqual([STATUS, REGION, OWNER])
    expect(getHeader(STATUS)).not.toHaveClass(MOVABLE_HEADER_CLASS)
    expect(getHeader(REGION)).toHaveClass(MOVABLE_HEADER_CLASS)
  })

  it('does not reorder columns while rows are grouped', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        grouping={[REGION]}
        onColumnOrderChange={onColumnOrderChange}
      />
    )
    const groupedOrder = getHeaderOrder()

    expect(getHeader(STATUS)).not.toHaveClass(MOVABLE_HEADER_CLASS)
    dragHeader(STATUS, OWNER)
    expect(getHeaderOrder()).toEqual(groupedOrder)
    expect(onColumnOrderChange).not.toHaveBeenCalled()
  })

  it('blocks the drop over a pinned column drawn over a scrolled-under one', () => {
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        pinFirstColumn
      />
    )
    const headerRow = getHeader(NAME).parentElement as HTMLElement
    Object.defineProperty(headerRow, 'getBoundingClientRect', {
      value: () => ({ left: -COLUMN_WIDTH, right: TABLE_BOUNDS.right })
    })

    fireEvent.mouseDown(getHeader(STATUS), {
      button: 0,
      clientX: columnCenterX(STATUS) - COLUMN_WIDTH
    })
    moveMouse({ clientX: COLUMN_WIDTH / 2 })

    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
  })
})

describe('Table column drag gesture', () => {
  mockColumnLayout()

  it('ends the drag and keeps the new order when the window loses focus', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    fireEvent.blur(window)

    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
    expect(onColumnOrderChange).toHaveBeenCalledWith([
      NAME,
      STATUS,
      REGION,
      OWNER
    ])
  })

  it('reports the drop to the latest onColumnOrderChange after a re-render mid-drag', () => {
    const firstHandler = vi.fn()
    const latestHandler = vi.fn()
    const { rerender } = render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={firstHandler}
      />
    )

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    rerender(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={latestHandler}
      />
    )
    fireEvent.mouseUp(window)

    expect(firstHandler).not.toHaveBeenCalled()
    expect(latestHandler).toHaveBeenCalledTimes(1)
  })

  it('applies locks changed by a re-render mid-drag', () => {
    const { rerender } = render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
      />
    )

    startDrag(REGION)
    rerender(
      <Table
        columnReorder={LOCK_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )
    moveMouse({ clientX: columnCenterX(OWNER) })

    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
  })

  it('reports the displayed order when the locks change after a move', () => {
    const onColumnOrderChange = vi.fn()
    const { rerender } = render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

    startDrag(REGION)
    moveMouse(FAR_AWAY)
    rerender(
      <Table
        columnReorder={LOCK_LAST}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )
    fireEvent.mouseUp(window)

    const displayedOrder = [NAME, STATUS, REGION, OWNER]
    expect(getHeaderOrder()).toEqual(displayedOrder)
    expect(onColumnOrderChange).toHaveBeenCalledWith(displayedOrder)
  })

  it('reports the order reached so far when the table unmounts mid-drag', () => {
    const onColumnOrderChange = vi.fn()
    const { unmount } = render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    unmount()

    expect(onColumnOrderChange).toHaveBeenCalledWith([
      NAME,
      STATUS,
      REGION,
      OWNER
    ])
  })

  it('does not start a drag from a link in a custom header', () => {
    const columnsWithLink: typeof COLUMNS = [
      ...COLUMNS.slice(0, 1),
      { accessorKey: REGION, header: () => <a href='#help'>Help</a> },
      ...COLUMNS.slice(2)
    ]
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={columnsWithLink}
        data={DATA}
      />
    )

    fireEvent.mouseDown(screen.getByRole('link'), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: columnCenterX(STATUS) })

    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
  })

  it('ends the drag when the button was released outside the window', () => {
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
      />
    )

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    fireEvent.mouseMove(window, { clientX: columnCenterX(OWNER) })

    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
    moveMouse({ clientX: columnCenterX(NAME) })
    expect(getHeaderOrder()).toEqual([NAME, STATUS, REGION, OWNER])
  })
})

describe('Table column drag edge scroll', () => {
  mockColumnLayout()

  it('follows a wheel scroll to beside the pinned column while the pointer rests on it', () => {
    const frames = mockAnimationFrames()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        pinFirstColumn
      />
    )
    mockScrollableBody()
    const headerRow = getHeader(NAME).parentElement as HTMLElement
    Object.defineProperty(headerRow, 'getBoundingClientRect', {
      value: () => ({ left: -SCROLLED_PAST, right: TABLE_BOUNDS.right })
    })

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(NAME) })
    fireEvent.wheel(window, { deltaX: WHEEL_DELTA })
    frames.runAll()

    expect(getHeaderOrder()).toEqual([NAME, STATUS, OWNER, REGION])
  })

  it('keeps scrolling while the pointer rests near an edge, until the end', () => {
    const frames = mockAnimationFrames()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
      />
    )
    const body = mockScrollableBody()
    const header = mockScrollable('tableHeaderWrapper')

    startDrag(REGION)
    moveMouse({ clientX: NEAR_RIGHT_EDGE })
    const pendingFrames = frames.runAll()

    expect(body.scrollLeft).toBe(MAX_SCROLL_LEFT)
    expect(header.scrollLeft).toBe(MAX_SCROLL_LEFT)
    expect(pendingFrames).toBe(0)
  })

  it('follows the scroll to beside the row actions while the pointer rests on them', () => {
    const frames = mockAnimationFrames()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        rowActions={ROW_ACTIONS}
      />
    )
    mockScrollableBody()
    mockHeaderRect(ROW_ACTIONS_COLUMN_ID, ACTIONS_DRAWN)

    startDrag(REGION)
    moveMouse({ clientX: NEAR_RIGHT_EDGE })
    frames.runAll()

    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    expect(getHeaderOrder()).toEqual(ORDER_BESIDE_ROW_ACTIONS)
  })

  it('follows the scroll to beside the row actions when the pinned column meets them', () => {
    const frames = mockAnimationFrames()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        pinFirstColumn
        rowActions={ROW_ACTIONS}
      />
    )
    mockScrollableBody()
    mockHeaderRect(ROW_ACTIONS_COLUMN_ID, ACTIONS_DRAWN)
    mockHeaderRect(NAME, {
      left: ACTIONS_DRAWN.left - COLUMN_WIDTH,
      right: ACTIONS_DRAWN.left
    })

    startDrag(REGION)
    moveMouse({ clientX: NEAR_RIGHT_EDGE })
    frames.runAll()

    expect(getHeaderOrder()).toEqual(ORDER_BESIDE_ROW_ACTIONS)
  })
})

describe('Table column drag input', () => {
  mockColumnLayout()

  const renderReorderable = (onColumnOrderChange = vi.fn()) =>
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

  it('keeps the press from selecting header text or starting a native drag', () => {
    renderReorderable()
    const sortLabel = screen.getByRole('button', { name: 'Region' })
    const startSelection = () =>
      fireEvent(
        sortLabel,
        new Event(DOM_EVENTS.SELECTSTART, { bubbles: true, cancelable: true })
      )

    const isPressDefaultKept = fireEvent.mouseDown(sortLabel, {
      button: 0,
      clientX: columnCenterX(REGION)
    })

    expect(isPressDefaultKept).toBe(true)
    expect(startSelection()).toBe(false)
    expect(fireEvent.dragStart(sortLabel)).toBe(false)
    fireEvent.mouseUp(window)
    expect(startSelection()).toBe(true)
  })

  it('does not report an order dragged away and back before the drop', () => {
    const onColumnOrderChange = vi.fn()
    renderReorderable(onColumnOrderChange)
    const regionStartX = columnCenterX(REGION)

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    moveMouse({ clientX: regionStartX })
    fireEvent.mouseUp(window)

    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
    expect(onColumnOrderChange).not.toHaveBeenCalled()
  })

  it('keeps dragging through a secondary button press, without a context menu', () => {
    const onColumnOrderChange = vi.fn()
    renderReorderable(onColumnOrderChange)

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    const isContextMenuShown = fireEvent.contextMenu(window)
    fireEvent.mouseUp(window, { button: SECONDARY_BUTTON })

    expect(isContextMenuShown).toBe(false)
    expect(getGhost()).toBeInTheDocument()
    fireEvent.mouseUp(window, { button: 0 })
    expect(onColumnOrderChange).toHaveBeenCalledWith([
      NAME,
      STATUS,
      REGION,
      OWNER
    ])
  })

  it('scrolls the table body and header, not the page, with the wheel while dragging', () => {
    renderReorderable()
    const body = mockScrollableBody()
    const header = mockScrollable('tableHeaderWrapper')

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    const isPageScrolled = fireEvent.wheel(window, { deltaX: WHEEL_DELTA })

    expect(isPageScrolled).toBe(false)
    expect(body.scrollLeft).toBe(WHEEL_DELTA)
    expect(header.scrollLeft).toBe(WHEEL_DELTA)
    fireEvent.mouseUp(window)
  })

  it('scrolls a page per page-mode wheel step while dragging', () => {
    renderReorderable()
    const body = mockScrollableBody()
    Object.defineProperty(body, 'clientWidth', { value: PAGE_WIDTH })

    startDrag(REGION)
    moveMouse({ clientX: columnCenterX(STATUS) })
    fireEvent.wheel(window, {
      deltaX: 1,
      deltaMode: WheelEvent.DOM_DELTA_PAGE
    })

    expect(body.scrollLeft).toBe(PAGE_WIDTH)
    fireEvent.mouseUp(window)
  })

  it('targets the column under the pointer when columns have fractional widths', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function getRect(this: HTMLElement) {
        if (this.classList.contains('tableScrollContainer')) {
          return TABLE_BOUNDS as DOMRect
        }
        const index = this.parentElement
          ? Array.from(this.parentElement.children).indexOf(this)
          : 0
        const left = this.tagName === 'TH' ? index * FRACTIONAL_WIDTH : 0
        return {
          left,
          right: left + FRACTIONAL_WIDTH,
          top: 0,
          bottom: ROW_HEIGHT
        } as DOMRect
      }
    )
    renderReorderable()
    const regionCenterX = FRACTIONAL_WIDTH + FRACTIONAL_WIDTH / 2
    const statusLastPixelX = STATUS_END_X - 1

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: regionCenterX
    })
    moveMouse({ clientX: statusLastPixelX })
    fireEvent.mouseUp(window)

    expect(getHeaderOrder()).toEqual([NAME, STATUS, REGION, OWNER])
  })

  it('leaves the wheel alone before the drag starts', () => {
    renderReorderable()
    mockScrollableBody()

    startDrag(REGION)

    expect(fireEvent.wheel(window, { deltaX: WHEEL_DELTA })).toBe(true)
    fireEvent.mouseUp(window)
  })
})
