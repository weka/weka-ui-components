import { DOM_EVENTS, EMPTY_STRING } from '#v2/utils/consts'

import { COLUMN_ID_ATTR } from './tableConsts'

import styles from './table.module.scss'

const EDGE_SCROLL_ZONE = 40
const EDGE_SCROLL_STEP = 20
/** Pixels per line for wheel events that report their delta in lines (Firefox). */
const WHEEL_LINE_HEIGHT = 16
const SWAP_ANIMATION_MS = 200
const SWAP_ANIMATION_EASING = 'ease-out'
const GHOST_OFFSET = 12
const COLUMN_SELECTOR = `[${COLUMN_ID_ATTR}]`
const HEADER_LABEL_SELECTOR = `.${styles.headerText}, .${styles.sortableHeader}`
const BODY_ROW_SELECTOR = ':scope > table > tbody > tr'
const STICKY_CELL_SELECTOR = `.${styles.stickyFirst}, .${styles.stickyActions}`

/** The header + body area the drag ghost is kept inside. */
export const DRAG_BOUNDS_SELECTOR = `.${styles.tableScrollContainer}`

/** The header's own horizontal scroller, kept in step with the body's. */
export const HEADER_SCROLL_SELECTOR = `.${styles.tableHeaderWrapper}`

export type ColumnLefts = Map<string, number>

export interface ColumnPositions {
  /** Where each cell sits in the row's layout. */
  layout: ColumnLefts
  /** Where each cell is drawn, including in-flight slides and sticky offsets. */
  drawn: ColumnLefts
}

function getColumnIdOf(cell: Element) {
  return cell.getAttribute(COLUMN_ID_ATTR) ?? EMPTY_STRING
}

function getHeaderCells(row: Element) {
  return Array.from(row.querySelectorAll<HTMLElement>(COLUMN_SELECTOR))
}

/**
 * A cell's drawn width. A slide only translates the cell, so this is also its
 * layout width; unlike `offsetWidth` it keeps fractions, which would otherwise
 * add up to a visible offset across stretched columns.
 */
function getCellWidth(cell: Element) {
  const { left, right } = cell.getBoundingClientRect()
  return right - left
}

/**
 * Left edge of each header cell relative to the row, from layout widths, so
 * cells still sliding from a previous swap are measured where they will land,
 * not where they are drawn.
 */
function getLayoutLefts(row: Element): ColumnLefts {
  const lefts: ColumnLefts = new Map()
  let left = 0
  getHeaderCells(row).forEach((cell) => {
    lefts.set(getColumnIdOf(cell), left)
    left += getCellWidth(cell)
  })
  return lefts
}

function findStickyCellAt(row: Element, clientX: number) {
  return Array.from(row.querySelectorAll(STICKY_CELL_SELECTOR)).find((cell) => {
    const { left, right } = cell.getBoundingClientRect()
    return clientX >= left && clientX < right
  })
}

function findStickyColumnIdAt(row: Element, clientX: number) {
  const stickyCell = findStickyCellAt(row, clientX)
  return stickyCell ? getColumnIdOf(stickyCell) : null
}

/**
 * When `clientX` is over a sticky header, the x just past its inner edge,
 * where the scrolling columns pass it (left of the row actions, right of the
 * pinned column) whichever way the table scrolls; otherwise `clientX`. This is
 * where the dragged column should follow a scroll to while the pointer rests
 * on a sticky header.
 */
export function besideStickyHeaderX(row: Element, clientX: number) {
  const stickyCell = findStickyCellAt(row, clientX)
  if (!stickyCell) {
    return clientX
  }
  const { left, right } = stickyCell.getBoundingClientRect()
  return stickyCell.classList.contains(styles.stickyActions) ? left - 1 : right
}

/**
 * The header cell whose layout position is under `clientX`, ignoring where
 * sticky cells are drawn, or the edge cell when the pointer is past the row's
 * start or end. Layout is not shifted by in-flight slides, so a swap can't
 * flip back and forth under a still pointer.
 */
export function findLayoutColumnIdAt(row: Element, clientX: number) {
  const cells = getHeaderCells(row)
  const x = clientX - row.getBoundingClientRect().left
  let left = 0
  for (const cell of cells) {
    const right = left + getCellWidth(cell)
    if (x < right) {
      return getColumnIdOf(cell)
    }
    left = right
  }
  const lastCell = cells.at(-1)
  return lastCell ? getColumnIdOf(lastCell) : null
}

/**
 * The header cell under `clientX`, as drawn: sticky cells first, since after a
 * horizontal scroll they cover other columns' layout positions, then
 * `findLayoutColumnIdAt`. Past the row's edges this is the outermost column,
 * so dragging beyond the table still targets (and is still blocked by) it.
 */
export function findHeaderColumnIdAt(row: Element, clientX: number) {
  return (
    findStickyColumnIdAt(row, clientX) ?? findLayoutColumnIdAt(row, clientX)
  )
}

/** Layout and drawn left edge of each header cell, relative to the row. */
export function measureColumnPositions(row: Element): ColumnPositions {
  const rowLeft = row.getBoundingClientRect().left
  return {
    layout: getLayoutLefts(row),
    drawn: new Map(
      getHeaderCells(row).map((cell) => [
        getColumnIdOf(cell),
        cell.getBoundingClientRect().left - rowLeft
      ])
    )
  }
}

function getRowCells(row: Element) {
  return Array.from(row.children).filter(
    (cell): cell is HTMLElement =>
      cell instanceof HTMLElement && cell.hasAttribute(COLUMN_ID_ATTR)
  )
}

/** The body's own rows (not a nested table's) that are at least partly in view. */
function getVisibleBodyRows(body: Element | null) {
  if (!body) {
    return []
  }
  const { top, bottom } = body.getBoundingClientRect()
  return Array.from(body.querySelectorAll(BODY_ROW_SELECTOR)).filter((row) => {
    const rect = row.getBoundingClientRect()
    return rect.bottom >= top && rect.top <= bottom
  })
}

/**
 * Slides the header and visible body cells of every column that moved in the
 * layout from its previously drawn position to its new one (FLIP), so a swap
 * reads as two columns trading places rather than a jump. Rows out of view are
 * skipped, so a long endless table does not start an animation per loaded
 * row. Columns that kept their layout position are left alone: a sticky cell
 * is drawn away from its layout position by the scroll offset, which would
 * otherwise read as a move.
 */
export function animateColumnShift(
  row: Element,
  before: ColumnPositions,
  body: Element | null
) {
  const shifts = new Map<string, number>()
  getLayoutLefts(row).forEach((left, columnId) => {
    const drawnBefore = before.drawn.get(columnId)
    if (drawnBefore !== undefined && before.layout.get(columnId) !== left) {
      shifts.set(columnId, drawnBefore - left)
    }
  })
  if (!shifts.size) {
    return
  }

  const rows = [row, ...getVisibleBodyRows(body)]
  rows.forEach((cellRow) => {
    getRowCells(cellRow).forEach((cell) => {
      const shift = shifts.get(getColumnIdOf(cell))
      if (shift === undefined || typeof cell.animate !== 'function') {
        return
      }
      cell.animate(
        [{ transform: `translateX(${shift}px)` }, { transform: 'none' }],
        { duration: SWAP_ANIMATION_MS, easing: SWAP_ANIMATION_EASING }
      )
    })
  })
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * Places the ghost next to the pointer but inside `bounds`, no wider than
 * them. Called imperatively so a drag does not re-render the table on every
 * move.
 */
export function moveColumnDragGhost(
  ghost: HTMLElement | null,
  x: number,
  y: number,
  bounds?: DOMRect
) {
  if (!ghost) {
    return
  }
  if (bounds) {
    ghost.style.maxWidth = `${bounds.right - bounds.left}px`
  }
  const left = x + GHOST_OFFSET
  const top = y + GHOST_OFFSET
  ghost.style.left = `${bounds ? clamp(left, bounds.left, bounds.right - ghost.offsetWidth) : left}px`
  ghost.style.top = `${bounds ? clamp(top, bounds.top, bounds.bottom - ghost.offsetHeight) : top}px`
}

export function getHeaderLabel(header: Element, fallback: string) {
  return (
    header.querySelector(HEADER_LABEL_SELECTOR)?.textContent?.trim() || fallback
  )
}

/**
 * Scrolls `container` one step toward the edge `clientX` is close to, and
 * returns the direction it actually scrolled: -1, 1, or 0 when the pointer is
 * away from the edges or the container is already scrolled to that end.
 * `follower` (the separately scrolled header) is moved along at once: its own
 * sync waits for the async `scroll` event, and hit-testing its cells before
 * then would use the previous scroll position.
 */
export function scrollNearEdge(
  container: HTMLElement | null,
  clientX: number,
  follower: Element | null
) {
  if (!container) {
    return 0
  }
  const { left, right } = container.getBoundingClientRect()
  const before = container.scrollLeft
  if (clientX < left + EDGE_SCROLL_ZONE) {
    container.scrollLeft -= EDGE_SCROLL_STEP
  }
  if (clientX > right - EDGE_SCROLL_ZONE) {
    container.scrollLeft += EDGE_SCROLL_STEP
  }
  if (follower) {
    follower.scrollLeft = container.scrollLeft
  }
  return Math.sign(container.scrollLeft - before)
}

/** A wheel delta in pixels, whatever unit its `deltaMode` reports it in. */
function toPixels(delta: number, deltaMode: number, pageSize: number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
    return delta * WHEEL_LINE_HEIGHT
  }
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    return delta * pageSize
  }
  return delta
}

/**
 * Scrolls `container` by a wheel event's deltas, keeping `follower` (the
 * header) in step as `scrollNearEdge` does, and returns the horizontal
 * direction it actually scrolled.
 */
export function scrollByWheel(
  container: HTMLElement | null,
  event: WheelEvent,
  follower: Element | null
) {
  if (!container) {
    return 0
  }
  const before = container.scrollLeft
  container.scrollLeft += toPixels(
    event.deltaX,
    event.deltaMode,
    container.clientWidth
  )
  container.scrollTop += toPixels(
    event.deltaY,
    event.deltaMode,
    container.clientHeight
  )
  if (follower) {
    follower.scrollLeft = container.scrollLeft
  }
  return Math.sign(container.scrollLeft - before)
}

/** Swallows the click that follows a drag so it does not also toggle sorting. */
export function suppressNextClick() {
  const stop = (event: Event) => {
    event.stopPropagation()
    event.preventDefault()
  }
  window.addEventListener(DOM_EVENTS.CLICK, stop, { capture: true, once: true })
  setTimeout(() =>
    window.removeEventListener(DOM_EVENTS.CLICK, stop, { capture: true })
  )
}
