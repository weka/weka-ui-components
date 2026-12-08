import type { ColumnDef } from '@tanstack/react-table'
import type { Mock } from 'vitest'

import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import { COLUMN_ID_ATTR, ROW_ACTIONS_COLUMN_ID } from './tableConsts'

interface Item {
  name: string
  region: string
  status: string
  owner: string
}

export const COLUMN_IDS = {
  NAME: 'name',
  REGION: 'region',
  STATUS: 'status',
  OWNER: 'owner'
} as const

export const COLUMN_WIDTH = 100
export const ROW_HEIGHT = 40

export const COLUMNS: ColumnDef<Item>[] = [
  { accessorKey: COLUMN_IDS.NAME, header: 'Name' },
  { accessorKey: COLUMN_IDS.REGION, header: 'Region' },
  { accessorKey: COLUMN_IDS.STATUS, header: 'Status' },
  { accessorKey: COLUMN_IDS.OWNER, header: 'Owner' }
]

export const ROW: Item = {
  name: 'fs-1',
  region: 'us',
  status: 'ok',
  owner: 'root'
}

export const DATA: Item[] = [ROW]

export const LOCK_FIRST_AND_LAST = { lockedStart: 1, lockedEnd: 1 }

export const getHeaderOrder = () =>
  Array.from(document.querySelectorAll('thead th')).map((cell) =>
    cell.getAttribute(COLUMN_ID_ATTR)
  )

export const getHeader = (columnId: string) =>
  screen.getByTestId(`column-header-${columnId}`)

export const columnCenterX = (columnId: string) =>
  getHeaderOrder().indexOf(columnId) * COLUMN_WIDTH + COLUMN_WIDTH / 2

const HELD_PRIMARY_BUTTON = 1

/** A pointer move with the primary button held, as during a real drag. */
export const moveMouse = (init: MouseEventInit) =>
  fireEvent.mouseMove(window, { buttons: HELD_PRIMARY_BUTTON, ...init })

export const dragHeader = (fromId: string, toId: string) => {
  const startX = columnCenterX(fromId)
  const endX = columnCenterX(toId)
  fireEvent.mouseDown(getHeader(fromId), { button: 0, clientX: startX })
  moveMouse({ clientX: endX })
  fireEvent.mouseUp(window, { clientX: endX })
}

export const GHOST_TESTID = 'column-drag-ghost'
export const OVERLAY_TESTID = 'column-drag-overlay'
export const DRAG_NUDGE = 20
export const FAR_AWAY = { clientX: 900, clientY: 400 }
export const TABLE_BOUNDS = { left: 0, top: 0, right: 400, bottom: 300 }
export const BLOCKED_GHOST_CLASS = 'columnDragGhostBlocked'
export const DRAGGING_HEADER_CLASS = 'draggingHeader'
export const DRAGGING_CELL_CLASS = 'draggingCell'
export const MOVABLE_CELL_CLASS = 'movableCell'
export const MOVABLE_HEADER_CLASS = 'movableHeader'
export const LEFT_OF_TABLE = -50
const STICKY_ACTIONS_DRAWN_LEFT = 250
export const ROW_ACTIONS = [{ key: 'edit', text: 'Edit' }]

export const getGhost = () => screen.getByTestId(GHOST_TESTID)
export const getBodyCell = (text: string) =>
  screen.getByText(text).closest('td')

export const animate: Mock = vi.fn()

export function mockColumnLayout() {
  beforeEach(() => {
    animate.mockClear()
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(
      COLUMN_WIDTH
    )
    HTMLElement.prototype.animate = animate
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function getRect(this: HTMLElement) {
        if (this.classList.contains('tableScrollContainer')) {
          return TABLE_BOUNDS as DOMRect
        }
        if (this.getAttribute(COLUMN_ID_ATTR) === ROW_ACTIONS_COLUMN_ID) {
          return {
            left: STICKY_ACTIONS_DRAWN_LEFT,
            right: STICKY_ACTIONS_DRAWN_LEFT + COLUMN_WIDTH
          } as DOMRect
        }
        const index = this.parentElement
          ? Array.from(this.parentElement.children).indexOf(this)
          : 0
        const left = index * COLUMN_WIDTH
        return {
          left,
          right: left + COLUMN_WIDTH,
          top: 0,
          bottom: ROW_HEIGHT
        } as DOMRect
      }
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
  })
}
