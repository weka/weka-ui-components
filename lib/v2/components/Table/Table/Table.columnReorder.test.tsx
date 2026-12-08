import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  animate,
  BLOCKED_GHOST_CLASS,
  COLUMN_IDS,
  COLUMN_WIDTH,
  columnCenterX,
  COLUMNS,
  DATA,
  DRAG_NUDGE,
  DRAGGING_CELL_CLASS,
  DRAGGING_HEADER_CLASS,
  dragHeader,
  FAR_AWAY,
  getBodyCell,
  getGhost,
  getHeader,
  getHeaderOrder,
  GHOST_TESTID,
  LEFT_OF_TABLE,
  LOCK_FIRST_AND_LAST,
  mockColumnLayout,
  MOVABLE_CELL_CLASS,
  moveMouse,
  OVERLAY_TESTID,
  ROW,
  ROW_ACTIONS,
  ROW_HEIGHT,
  TABLE_BOUNDS
} from './columnReorderTestUtils'
import { Table } from './Table'
import { COLUMN_ID_ATTR, ROW_ACTIONS_COLUMN_ID } from './tableConsts'

const { NAME, REGION, STATUS, OWNER } = COLUMN_IDS

const SETTINGS_BUTTON_TESTID = 'table-settings-button'
const RESET_DEFAULTS_TESTID = 'table-settings-reset-defaults'

const countAnimatedCells = (columnId: string) =>
  animate.mock.contexts.filter(
    (cell) => (cell as HTMLElement).getAttribute(COLUMN_ID_ATTR) === columnId
  ).length

describe('Table column reorder', () => {
  mockColumnLayout()

  it('does not make headers draggable by default', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

    dragHeader(REGION, STATUS)

    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
    expect(onColumnOrderChange).not.toHaveBeenCalled()
  })

  it('moves a column on drop and reports the new order once', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
      />
    )

    dragHeader(REGION, STATUS)

    const expectedOrder = [NAME, STATUS, REGION, OWNER]
    expect(getHeaderOrder()).toEqual(expectedOrder)
    expect(onColumnOrderChange).toHaveBeenCalledTimes(1)
    expect(onColumnOrderChange).toHaveBeenCalledWith(expectedOrder)
  })

  it('does not move a column past a locked one', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    dragHeader(STATUS, OWNER)
    dragHeader(REGION, NAME)

    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
  })

  it('marks only movable headers', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    const movableClass = getHeader(REGION).className
    expect(getHeader(NAME).className).not.toBe(movableClass)
    expect(getHeader(OWNER).className).not.toBe(movableClass)
    expect(getHeader(STATUS).className).toBe(movableClass)
  })

  it('locks the first column when it is pinned', () => {
    render(
      <Table
        columnReorder={{}}
        columns={COLUMNS}
        data={DATA}
        pinFirstColumn
      />
    )

    dragHeader(NAME, REGION)

    expect(getHeaderOrder()[0]).toBe(NAME)
  })

  it('renders the initial order, keeping locked columns in place', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        initialColumnOrder={[OWNER, STATUS, NAME, REGION]}
      />
    )

    expect(getHeaderOrder()).toEqual([NAME, STATUS, REGION, OWNER])
  })

  it('does not toggle sorting when the drag ends on the label', () => {
    const onExternalSortingChange = vi.fn()
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        onExternalSortingChange={onExternalSortingChange}
      />
    )
    onExternalSortingChange.mockClear()

    const label = screen.getByRole('button', { name: 'Region' })
    fireEvent.mouseDown(label, { button: 0, clientX: columnCenterX(REGION) })
    moveMouse({ clientX: columnCenterX(STATUS) })
    fireEvent.mouseUp(window)
    fireEvent.click(label)

    expect(onExternalSortingChange).not.toHaveBeenCalled()
  })

  it('restores and reports definition order on reset to defaults', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        initialColumnOrder={[NAME, STATUS, REGION, OWNER]}
        onColumnOrderChange={onColumnOrderChange}
        onResetToDefaults={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTestId(SETTINGS_BUTTON_TESTID))
    fireEvent.click(screen.getByTestId(RESET_DEFAULTS_TESTID))

    const definitionOrder = [NAME, REGION, STATUS, OWNER]
    expect(getHeaderOrder()).toEqual(definitionOrder)
    expect(onColumnOrderChange).toHaveBeenCalledWith(definitionOrder)
  })

  it('still sorts on a plain click of a movable header', () => {
    const onExternalSortingChange = vi.fn()
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        onExternalSortingChange={onExternalSortingChange}
      />
    )
    onExternalSortingChange.mockClear()

    const label = screen.getByRole('button', { name: 'Region' })
    fireEvent.mouseDown(label, { button: 0, clientX: columnCenterX(REGION) })
    fireEvent.mouseUp(window)
    fireEvent.click(label)

    expect(onExternalSortingChange).toHaveBeenCalledWith([
      { id: REGION, desc: false }
    ])
  })
})

describe('Table column order set through the table instance', () => {
  mockColumnLayout()

  it('applies each of several updates made in one event', () => {
    const reverse = (order: string[]) => [...order].reverse()
    const firstToEnd = ([first, ...rest]: string[]) => [...rest, first]
    const columnsWithOrderControl: typeof COLUMNS = [
      {
        accessorKey: NAME,
        enableSorting: false,
        header: ({ table }) => (
          <button
            type='button'
            onClick={() => {
              table.setColumnOrder(reverse)
              table.setColumnOrder(firstToEnd)
            }}
          >
            Reorder twice
          </button>
        )
      },
      ...COLUMNS.slice(1)
    ]
    render(
      <Table
        columnReorder={{}}
        columns={columnsWithOrderControl}
        data={DATA}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reorder twice' }))

    expect(getHeaderOrder()).toEqual([STATUS, REGION, NAME, OWNER])
  })
})

describe('Table column order without columnReorder', () => {
  mockColumnLayout()

  it('keeps applying column order set through the table instance', () => {
    const ownerFirst = [OWNER, NAME, REGION, STATUS]
    const columnsWithOrderControl: typeof COLUMNS = [
      {
        accessorKey: NAME,
        enableSorting: false,
        header: ({ table }) => (
          <button
            onClick={() => table.setColumnOrder(ownerFirst)}
            type='button'
          >
            Owner first
          </button>
        )
      },
      ...COLUMNS.slice(1)
    ]
    render(
      <Table
        columns={columnsWithOrderControl}
        data={DATA}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Owner first' }))

    expect(getHeaderOrder()).toEqual(ownerFirst)
  })

  it('does not report the column order on reset to defaults', () => {
    const onColumnOrderChange = vi.fn()
    render(
      <Table
        columns={COLUMNS}
        data={DATA}
        onColumnOrderChange={onColumnOrderChange}
        onResetToDefaults={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTestId(SETTINGS_BUTTON_TESTID))
    fireEvent.click(screen.getByTestId(RESET_DEFAULTS_TESTID))

    expect(onColumnOrderChange).not.toHaveBeenCalled()
  })
})

describe('Table column drag feedback', () => {
  mockColumnLayout()

  it('shows the column name next to the pointer only while dragging', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()

    moveMouse({
      clientX: columnCenterX(REGION) + DRAG_NUDGE
    })
    expect(screen.getByTestId(GHOST_TESTID)).toHaveTextContent('Region')

    fireEvent.mouseUp(window)
    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()
  })

  it('keeps the column name inside the table, and no wider, when the pointer leaves it', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse(FAR_AWAY)

    expect(getGhost().style.left).toBe(`${TABLE_BOUNDS.right - COLUMN_WIDTH}px`)
    expect(getGhost().style.top).toBe(`${TABLE_BOUNDS.bottom}px`)
    expect(getGhost().style.maxWidth).toBe(
      `${TABLE_BOUNDS.right - TABLE_BOUNDS.left}px`
    )
  })

  it('covers the page while dragging so nothing else reacts to the pointer', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    expect(screen.queryByTestId(OVERLAY_TESTID)).not.toBeInTheDocument()

    moveMouse(FAR_AWAY)
    expect(screen.getByTestId(OVERLAY_TESTID).parentElement).toBe(document.body)

    fireEvent.mouseUp(window)
    expect(screen.queryByTestId(OVERLAY_TESTID)).not.toBeInTheDocument()
  })

  it('marks only the dragged column while it moves', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: columnCenterX(STATUS) })
    expect(getHeader(REGION)).toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getHeader(STATUS)).not.toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getBodyCell(ROW.region)).toHaveClass(DRAGGING_CELL_CLASS)
    expect(getBodyCell(ROW.status)).not.toHaveClass(DRAGGING_CELL_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeader(REGION)).not.toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getBodyCell(ROW.region)).not.toHaveClass(DRAGGING_CELL_CLASS)
  })

  it('keeps movable body cells positioned before, during and after a drag', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )
    expect(getBodyCell(ROW.name)).not.toHaveClass(MOVABLE_CELL_CLASS)
    expect(getBodyCell(ROW.region)).toHaveClass(MOVABLE_CELL_CLASS)

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: columnCenterX(STATUS) })
    expect(getBodyCell(ROW.region)).toHaveClass(MOVABLE_CELL_CLASS)

    fireEvent.mouseUp(window)
    expect(getBodyCell(ROW.region)).toHaveClass(MOVABLE_CELL_CLASS)
  })

  it('turns the column name red only over a locked column', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: columnCenterX(NAME) })
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    expect(getHeaderOrder()[0]).toBe(NAME)

    moveMouse({ clientX: columnCenterX(STATUS) })
    expect(getGhost()).not.toHaveClass(BLOCKED_GHOST_CLASS)
  })

  it('stays red when the pointer leaves the table past a locked edge column', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: LEFT_OF_TABLE })
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)

    moveMouse(FAR_AWAY)
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual([NAME, REGION, STATUS, OWNER])
  })

  it('moves a column to the edge when the pointer leaves the table past a movable column', () => {
    render(
      <Table
        columnReorder={{}}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse(FAR_AWAY)
    expect(getGhost()).not.toHaveClass(BLOCKED_GHOST_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual([NAME, STATUS, OWNER, REGION])
  })
})

describe('Table column swap animation', () => {
  mockColumnLayout()

  it('does not slide a sticky column drawn away from its layout position', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        rowActions={ROW_ACTIONS}
      />
    )

    const besideStickyActionsX = columnCenterX(STATUS) - DRAG_NUDGE
    fireEvent.mouseDown(getHeader(REGION), {
      button: 0,
      clientX: columnCenterX(REGION)
    })
    moveMouse({ clientX: besideStickyActionsX })
    fireEvent.mouseUp(window)

    expect(countAnimatedCells(REGION)).toBeGreaterThan(0)
    expect(countAnimatedCells(ROW_ACTIONS_COLUMN_ID)).toBe(0)
  })

  it('slides the header and body cells of both swapped columns', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    dragHeader(REGION, STATUS)

    expect(countAnimatedCells(REGION)).toBe(2)
    expect(countAnimatedCells(STATUS)).toBe(2)
    expect(animate.mock.calls).toHaveLength(
      countAnimatedCells(REGION) + countAnimatedCells(STATUS)
    )
  })

  it('does not slide the cells of body rows out of view', () => {
    const rowBelowView = { ...ROW, region: 'eu' }
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={[ROW, rowBelowView]}
      />
    )
    const rowBelowViewElement = getBodyCell(rowBelowView.region)?.parentElement
    Object.defineProperty(rowBelowViewElement, 'getBoundingClientRect', {
      value: () => ({
        top: TABLE_BOUNDS.bottom + ROW_HEIGHT,
        bottom: TABLE_BOUNDS.bottom + 2 * ROW_HEIGHT
      })
    })

    dragHeader(REGION, STATUS)

    expect(countAnimatedCells(REGION)).toBe(2)
  })
})
