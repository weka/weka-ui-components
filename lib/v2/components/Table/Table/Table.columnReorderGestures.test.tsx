import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  BLOCKED_GHOST_CLASS,
  COLUMN_WIDTH,
  columnCenterX,
  COLUMNS,
  DATA,
  dragHeader,
  getGhost,
  getHeader,
  getHeaderOrder,
  GHOST_TESTID,
  mockColumnLayout,
  moveMouse,
  ROW_ACTIONS,
  TABLE_BOUNDS
} from './columnReorderTestUtils'
import { Table } from './Table'
import { COLUMN_ID_ATTR, ROW_ACTIONS_COLUMN_ID } from './tableConsts'

const REORDER_ALL = {}
const MOVABLE_HEADER_CLASS = 'movableHeader'
const NEAR_RIGHT_EDGE = TABLE_BOUNDS.right - 10
const MAX_SCROLL_LEFT = 50
const MAX_FRAMES = 20

const startDrag = (columnId: string) =>
  fireEvent.mouseDown(getHeader(columnId), {
    button: 0,
    clientX: columnCenterX(columnId)
  })

function mockScrollableBody() {
  const body = document.querySelector<HTMLElement>('.tableWrapper')
  if (!body) {
    throw new Error('table body not rendered')
  }
  let scrollLeft = 0
  Object.defineProperty(body, 'getBoundingClientRect', {
    value: () => TABLE_BOUNDS
  })
  Object.defineProperty(body, 'scrollLeft', {
    get: () => scrollLeft,
    set: (value: number) => {
      scrollLeft = Math.min(Math.max(value, 0), MAX_SCROLL_LEFT)
    }
  })
  return body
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
        initialColumnVisibility={{ name: false }}
        pinFirstColumn
      />
    )

    expect(getHeader('region')).not.toHaveClass(MOVABLE_HEADER_CLASS)
    expect(getHeader('status')).toHaveClass(MOVABLE_HEADER_CLASS)
  })

  it('does not reorder columns while rows are grouped', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
        grouping={['region']}
        onColumnOrderChange={onColumnOrderChange}
      />
    )
    const groupedOrder = getHeaderOrder()

    expect(getHeader('status')).not.toHaveClass(MOVABLE_HEADER_CLASS)
    dragHeader('status', 'owner')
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
    const headerRow = getHeader('name').parentElement as HTMLElement
    Object.defineProperty(headerRow, 'getBoundingClientRect', {
      value: () => ({ left: -COLUMN_WIDTH, right: TABLE_BOUNDS.right })
    })

    fireEvent.mouseDown(getHeader('status'), {
      button: 0,
      clientX: columnCenterX('status') - COLUMN_WIDTH
    })
    moveMouse({ clientX: COLUMN_WIDTH / 2 })

    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual(['name', 'region', 'status', 'owner'])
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

    startDrag('region')
    moveMouse({ clientX: columnCenterX('status') })
    fireEvent.blur(window)

    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
    expect(onColumnOrderChange).toHaveBeenCalledWith([
      'name',
      'status',
      'region',
      'owner'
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

    startDrag('region')
    moveMouse({ clientX: columnCenterX('status') })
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

    startDrag('region')
    moveMouse({ clientX: columnCenterX('status') })
    unmount()

    expect(onColumnOrderChange).toHaveBeenCalledWith([
      'name',
      'status',
      'region',
      'owner'
    ])
  })

  it('ends the drag when the button was released outside the window', () => {
    render(
      <Table
        columnReorder={REORDER_ALL}
        columns={COLUMNS}
        data={DATA}
      />
    )

    startDrag('region')
    moveMouse({ clientX: columnCenterX('status') })
    fireEvent.mouseMove(window, { clientX: columnCenterX('owner') })

    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
    moveMouse({ clientX: columnCenterX('name') })
    expect(getHeaderOrder()).toEqual(['name', 'status', 'region', 'owner'])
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

    startDrag('region')
    moveMouse({ clientX: NEAR_RIGHT_EDGE })
    const pendingFrames = frames.runAll()

    expect(body.scrollLeft).toBe(MAX_SCROLL_LEFT)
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
    const actionsHeader = document.querySelector(
      `thead [${COLUMN_ID_ATTR}="${ROW_ACTIONS_COLUMN_ID}"]`
    )
    Object.defineProperty(actionsHeader, 'getBoundingClientRect', {
      value: () => ({
        left: TABLE_BOUNDS.right - COLUMN_WIDTH / 2,
        right: TABLE_BOUNDS.right
      })
    })

    startDrag('region')
    moveMouse({ clientX: NEAR_RIGHT_EDGE })
    frames.runAll()

    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    expect(getHeaderOrder()).toEqual([
      'name',
      'status',
      'owner',
      'region',
      ROW_ACTIONS_COLUMN_ID
    ])
  })
})
