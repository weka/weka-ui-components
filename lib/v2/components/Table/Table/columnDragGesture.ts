import type { ColumnPositions } from './columnDragDom'
import type { ColumnDragGhostState } from './ColumnDragGhost'
import type { ColumnOrderState } from '@tanstack/react-table'
import type { Dispatch, RefObject, SetStateAction } from 'react'

import { DOM_EVENTS } from '#v2/utils/consts'

import {
  besideStickyHeaderX,
  clamp,
  DRAG_BOUNDS_SELECTOR,
  findHeaderColumnIdAt,
  findLayoutColumnIdAt,
  getHeaderLabel,
  HEADER_SCROLL_SELECTOR,
  measureColumnPositions,
  moveColumnDragGhost,
  scrollByWheel,
  scrollNearEdge,
  suppressNextClick
} from './columnDragDom'
import { isSameColumnOrder, moveColumnIdToward } from './columnOrder'

import styles from './table.module.scss'

const DRAG_START_THRESHOLD = 5
/** `MouseEvent.button` of the primary button. */
export const PRIMARY_BUTTON = 0
/** `MouseEvent.buttons` bit set while the primary button is held. */
const PRIMARY_BUTTON_HELD = 1
/** Lets the wheel handler cancel the page scroll; listeners are passive by default on `window`. */
const NOT_PASSIVE = { passive: false }
/**
 * Browser defaults cancelled for the whole press. Text selection and the
 * browser's own drag of selected text would otherwise start with the press;
 * a native drag also stops the mouse events. Cancelling these, not the
 * `mousedown`, leaves the header's own click and focus alone.
 */
const CANCELLED_DEFAULTS = [
  DOM_EVENTS.SELECTSTART,
  DOM_EVENTS.DRAGSTART,
  DOM_EVENTS.CONTEXTMENU
]

export interface PendingColumnShift {
  row: Element
  before: ColumnPositions
}

/** What a column drag reads and updates in the table that owns it. */
export interface ColumnDragGestureContext {
  columnId: string
  header: HTMLElement
  row: Element
  startX: number
  startOrder: ColumnOrderState
  scrollContainerRef: RefObject<HTMLDivElement | null>
  ghostRef: RefObject<HTMLDivElement | null>
  pointerRef: RefObject<{ x: number; y: number }>
  dragBoundsRef: RefObject<Element | null>
  pendingShiftRef: RefObject<PendingColumnShift | null>
  movableIdsRef: RefObject<Set<string>>
  resolveOrderRef: RefObject<(order: ColumnOrderState) => ColumnOrderState>
  onColumnOrderChangeRef: RefObject<
    ((order: ColumnOrderState) => void) | undefined
  >
  setSavedOrder: (order: ColumnOrderState) => void
  setDragGhost: Dispatch<SetStateAction<ColumnDragGhostState | null>>
  setDraggingColumnId: (columnId: string | undefined) => void
}

/**
 * Runs one header drag from its mousedown: listens on the window until the
 * primary button is released (or the window loses focus), moving the column
 * as the pointer crosses others. Returns the function that ends it early,
 * keeping and reporting the order reached so far.
 */
export function startColumnDragGesture(ctx: ColumnDragGestureContext) {
  const { columnId, header, row, startX, startOrder } = ctx
  let pointerX = startX
  let order = startOrder
  let isDragging = false
  let isEnded = false
  let edgeScrollFrame = 0

  // Read at each move, so locks changed by a re-render mid-drag apply at
  // once; if the dragged column itself got locked, every target is blocked.
  const isLockedTarget = (targetId: string | null) =>
    targetId !== null &&
    ![targetId, columnId].every((id) => ctx.movableIdsRef.current.has(id))

  const retarget = (
    clientX: number,
    direction: number,
    isScrolling = false
  ) => {
    const bounds = ctx.dragBoundsRef.current?.getBoundingClientRect()
    const pointerTargetX = bounds
      ? clamp(clientX, bounds.left, bounds.right - 1)
      : clientX
    const isOverLocked = isLockedTarget(
      findHeaderColumnIdAt(row, pointerTargetX)
    )
    ctx.setDragGhost((ghost) =>
      ghost && ghost.isBlocked !== isOverLocked
        ? { ...ghost, isBlocked: isOverLocked }
        : ghost
    )
    // While scrolling, the target is the scrolling column beside the sticky
    // header under the pointer. That spot can land on another sticky header
    // when the pinned and row-actions columns meet, so match it by layout.
    const targetId = isScrolling
      ? findLayoutColumnIdAt(
          row,
          besideStickyHeaderX(row, pointerTargetX, direction)
        )
      : findHeaderColumnIdAt(row, pointerTargetX)
    if (!targetId || targetId === columnId || isLockedTarget(targetId)) {
      return
    }
    // Locks or columns changed by a re-render mid-drag apply to the
    // gesture's order too, so it stays the order the table displays.
    const current = ctx.resolveOrderRef.current(order)
    const next = moveColumnIdToward(current, columnId, targetId, direction)
    if (next === current) {
      return
    }
    ctx.pendingShiftRef.current = {
      row,
      before: measureColumnPositions(row)
    }
    order = next
    ctx.setSavedOrder(order)
  }

  // Scrolling moves the columns under a still pointer, which reads as the
  // pointer travelling in the scroll direction. The edge zone is often
  // under a locked sticky column, so the dragged column follows the scroll
  // to the cell beside it instead of stalling while the ghost shows red.
  const edgeScroll = () => {
    const direction = scrollNearEdge(
      ctx.scrollContainerRef.current,
      pointerX,
      header.closest(HEADER_SCROLL_SELECTOR)
    )
    if (!direction) {
      edgeScrollFrame = 0
      return
    }
    retarget(pointerX, direction, true)
    edgeScrollFrame = requestAnimationFrame(edgeScroll)
  }

  const beginDrag = () => {
    isDragging = true
    document.documentElement.classList.add(styles.columnDragging)
    ctx.dragBoundsRef.current = header.closest(DRAG_BOUNDS_SELECTOR)
    ctx.setDraggingColumnId(columnId)
    ctx.setDragGhost({
      label: getHeaderLabel(header, columnId),
      isBlocked: false
    })
  }

  const handleMove = (moveEvent: MouseEvent) => {
    // A release outside the window (e.g. after switching apps) never
    // reaches it as `mouseup`.
    // eslint-disable-next-line sonarjs/bitwise-operators -- `buttons` is a bitmask
    if (!(moveEvent.buttons & PRIMARY_BUTTON_HELD)) {
      finishDrag(false)
      return
    }
    const { clientX, clientY } = moveEvent
    ctx.pointerRef.current = { x: clientX, y: clientY }
    if (!isDragging) {
      if (Math.abs(clientX - startX) < DRAG_START_THRESHOLD) {
        return
      }
      beginDrag()
    }
    moveColumnDragGhost(
      ctx.ghostRef.current,
      clientX,
      clientY,
      ctx.dragBoundsRef.current?.getBoundingClientRect()
    )
    const direction = Math.sign(clientX - pointerX)
    pointerX = clientX
    retarget(clientX, direction)
    if (!edgeScrollFrame) {
      edgeScrollFrame = requestAnimationFrame(edgeScroll)
    }
  }

  // The drag layer covers the table, so wheel and trackpad scrolling would
  // otherwise do nothing until the drop.
  const handleWheel = (wheelEvent: WheelEvent) => {
    if (!isDragging) {
      return
    }
    // The wheel lands on the drag layer, not the table, so the browser would
    // scroll the page as well.
    wheelEvent.preventDefault()
    const direction = scrollByWheel(
      ctx.scrollContainerRef.current,
      wheelEvent,
      header.closest(HEADER_SCROLL_SELECTOR)
    )
    if (direction) {
      retarget(pointerX, direction, true)
    }
  }

  const cancelDefault = (defaultEvent: Event) => defaultEvent.preventDefault()

  const endDrag = () => {
    cancelAnimationFrame(edgeScrollFrame)
    window.removeEventListener(DOM_EVENTS.MOUSEMOVE, handleMove)
    window.removeEventListener(DOM_EVENTS.MOUSEUP, handleUp)
    window.removeEventListener(DOM_EVENTS.BLUR, handleBlur)
    window.removeEventListener(DOM_EVENTS.WHEEL, handleWheel)
    CANCELLED_DEFAULTS.forEach((eventName) =>
      window.removeEventListener(eventName, cancelDefault)
    )
    document.documentElement.classList.remove(styles.columnDragging)
    ctx.setDragGhost(null)
    ctx.setDraggingColumnId(undefined)
  }

  function finishDrag(isClickFollowing: boolean) {
    if (isEnded) {
      return
    }
    isEnded = true
    endDrag()
    if (!isDragging) {
      return
    }
    if (isClickFollowing) {
      suppressNextClick()
    }
    const finalOrder = ctx.resolveOrderRef.current(order)
    if (
      !isSameColumnOrder(finalOrder, ctx.resolveOrderRef.current(startOrder))
    ) {
      ctx.onColumnOrderChangeRef.current?.(finalOrder)
    }
  }

  function handleUp(upEvent: MouseEvent) {
    if (upEvent.button === PRIMARY_BUTTON) {
      finishDrag(true)
    }
  }

  function handleBlur() {
    finishDrag(false)
  }

  window.addEventListener(DOM_EVENTS.MOUSEMOVE, handleMove)
  window.addEventListener(DOM_EVENTS.MOUSEUP, handleUp)
  window.addEventListener(DOM_EVENTS.BLUR, handleBlur)
  window.addEventListener(DOM_EVENTS.WHEEL, handleWheel, NOT_PASSIVE)
  CANCELLED_DEFAULTS.forEach((eventName) =>
    window.addEventListener(eventName, cancelDefault)
  )
  return handleBlur
}
