import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  animate,
  BLOCKED_GHOST_CLASS,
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
  ROW_ACTIONS,
  TABLE_BOUNDS
} from './columnReorderTestUtils'
import { Table } from './Table'
import { COLUMN_ID_ATTR, ROW_ACTIONS_COLUMN_ID } from './tableConsts'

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

    dragHeader('region', 'status')

    expect(getHeaderOrder()).toEqual(['name', 'region', 'status', 'owner'])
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

    dragHeader('region', 'status')

    const expectedOrder = ['name', 'status', 'region', 'owner']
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

    dragHeader('status', 'owner')
    dragHeader('region', 'name')

    expect(getHeaderOrder()).toEqual(['name', 'region', 'status', 'owner'])
  })

  it('marks only movable headers', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    const movableClass = getHeader('region').className
    expect(getHeader('name').className).not.toBe(movableClass)
    expect(getHeader('owner').className).not.toBe(movableClass)
    expect(getHeader('status').className).toBe(movableClass)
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

    dragHeader('name', 'region')

    expect(getHeaderOrder()[0]).toBe('name')
  })

  it('renders the initial order, keeping locked columns in place', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        initialColumnOrder={['owner', 'status', 'name', 'region']}
      />
    )

    expect(getHeaderOrder()).toEqual(['name', 'status', 'region', 'owner'])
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
    fireEvent.mouseDown(label, { button: 0, clientX: columnCenterX('region') })
    moveMouse({ clientX: columnCenterX('status') })
    fireEvent.mouseUp(window)
    fireEvent.click(label)

    expect(onExternalSortingChange).not.toHaveBeenCalled()
  })

  it('restores definition order on reset to defaults', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        initialColumnOrder={['name', 'status', 'region', 'owner']}
        onResetToDefaults={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTestId('table-settings-button'))
    fireEvent.click(screen.getByTestId('table-settings-reset-defaults'))

    expect(getHeaderOrder()).toEqual(['name', 'region', 'status', 'owner'])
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
    fireEvent.mouseDown(label, { button: 0, clientX: columnCenterX('region') })
    fireEvent.mouseUp(window)
    fireEvent.click(label)

    expect(onExternalSortingChange).toHaveBeenCalledWith([
      { id: 'region', desc: false }
    ])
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

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    expect(screen.queryByTestId(GHOST_TESTID)).not.toBeInTheDocument()

    moveMouse({
      clientX: columnCenterX('region') + DRAG_NUDGE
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

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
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

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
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

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse({ clientX: columnCenterX('status') })
    expect(getHeader('region')).toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getHeader('status')).not.toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getBodyCell('us')).toHaveClass(DRAGGING_CELL_CLASS)
    expect(getBodyCell('ok')).not.toHaveClass(DRAGGING_CELL_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeader('region')).not.toHaveClass(DRAGGING_HEADER_CLASS)
    expect(getBodyCell('us')).not.toHaveClass(DRAGGING_CELL_CLASS)
  })

  it('keeps movable body cells positioned before, during and after a drag', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )
    expect(getBodyCell('fs-1')).not.toHaveClass(MOVABLE_CELL_CLASS)
    expect(getBodyCell('us')).toHaveClass(MOVABLE_CELL_CLASS)

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse({ clientX: columnCenterX('status') })
    expect(getBodyCell('us')).toHaveClass(MOVABLE_CELL_CLASS)

    fireEvent.mouseUp(window)
    expect(getBodyCell('us')).toHaveClass(MOVABLE_CELL_CLASS)
  })

  it('turns the column name red only over a locked column', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse({ clientX: columnCenterX('name') })
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)
    expect(getHeaderOrder()[0]).toBe('name')

    moveMouse({ clientX: columnCenterX('status') })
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

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse({ clientX: LEFT_OF_TABLE })
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)

    moveMouse(FAR_AWAY)
    expect(getGhost()).toHaveClass(BLOCKED_GHOST_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual(['name', 'region', 'status', 'owner'])
  })

  it('moves a column to the edge when the pointer leaves the table past a movable column', () => {
    render(
      <Table
        columnReorder={{}}
        columns={COLUMNS}
        data={DATA}
      />
    )

    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse(FAR_AWAY)
    expect(getGhost()).not.toHaveClass(BLOCKED_GHOST_CLASS)

    fireEvent.mouseUp(window)
    expect(getHeaderOrder()).toEqual(['name', 'status', 'owner', 'region'])
  })

  it('does not slide a sticky column drawn away from its layout position', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
        rowActions={ROW_ACTIONS}
      />
    )

    const besideStickyActionsX = columnCenterX('status') - DRAG_NUDGE
    fireEvent.mouseDown(getHeader('region'), {
      button: 0,
      clientX: columnCenterX('region')
    })
    moveMouse({ clientX: besideStickyActionsX })
    fireEvent.mouseUp(window)

    const animatedColumns = animate.mock.contexts.map((cell) =>
      (cell as HTMLElement).getAttribute(COLUMN_ID_ATTR)
    )
    expect(animatedColumns).toContain('region')
    expect(animatedColumns).not.toContain(ROW_ACTIONS_COLUMN_ID)
  })

  it('slides the header and body cells of both swapped columns', () => {
    render(
      <Table
        columnReorder={LOCK_FIRST_AND_LAST}
        columns={COLUMNS}
        data={DATA}
      />
    )

    dragHeader('region', 'status')

    const animatedColumns = animate.mock.contexts.map((cell) =>
      (cell as HTMLElement).getAttribute(COLUMN_ID_ATTR)
    )
    const countOf = (columnId: string) =>
      animatedColumns.filter((id) => id === columnId).length
    expect(countOf('region')).toBe(2)
    expect(countOf('status')).toBe(2)
    expect(animatedColumns).toHaveLength(countOf('region') + countOf('status'))
  })
})
