import type { ColumnPositions } from '../columnDragDom'
import type { ColumnDragGhostState } from '../ColumnDragGhost'
import type { ColumnReorderConfig } from '../columnOrder'
import type {
  ColumnDef,
  ColumnOrderState,
  OnChangeFn,
  VisibilityState
} from '@tanstack/react-table'
import type { MouseEvent as ReactMouseEvent, RefObject } from 'react'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { functionalUpdate } from '@tanstack/react-table'

import { DOM_EVENTS } from '#v2/utils/consts'

import { extractTanStackColumnIds } from '../../tableUtils'
import {
  animateColumnShift,
  besideStickyHeaderX,
  clamp,
  DRAG_BOUNDS_SELECTOR,
  findHeaderColumnIdAt,
  getHeaderLabel,
  HEADER_SCROLL_SELECTOR,
  measureColumnPositions,
  moveColumnDragGhost,
  scrollNearEdge,
  suppressNextClick
} from '../columnDragDom'
import {
  moveColumnIdToward,
  normalizeColumnOrder,
  splitColumnIds
} from '../columnOrder'

import styles from '../table.module.scss'

const DRAG_START_THRESHOLD = 5
const PRIMARY_BUTTON = 0
/** `MouseEvent.buttons` bit set while the primary button is held. */
const PRIMARY_BUTTON_HELD = 1
const EMPTY_ORDER: ColumnOrderState = []
const NO_MOVABLE_IDS = new Set<string>()

// The header's own sort label is a `[role=button]` and is meant to be dragged.
const NON_DRAG_TARGETS = [
  'a',
  'button',
  'input',
  'label',
  'select',
  'textarea',
  '[contenteditable]:not([contenteditable="false"])',
  `[role="button"]:not(.${styles.sortableHeader})`,
  `.${styles.resizer}`
].join(', ')

interface UseColumnReorderParams<TData> {
  columns: ColumnDef<TData>[]
  columnReorder?: ColumnReorderConfig
  columnVisibility: VisibilityState
  isGrouped: boolean
  pinFirstColumn: boolean
  initialColumnOrder?: ColumnOrderState
  onColumnOrderChange?: (order: ColumnOrderState) => void
  scrollContainerRef: RefObject<HTMLDivElement | null>
}

interface PendingShift {
  row: Element
  before: ColumnPositions
}

type ResolvedColumnOrderParams<TData> = Pick<
  UseColumnReorderParams<TData>,
  | 'columns'
  | 'columnReorder'
  | 'columnVisibility'
  | 'isGrouped'
  | 'pinFirstColumn'
> & { savedOrder: ColumnOrderState }

/**
 * The rendered column order (saved order with locks applied), which columns
 * can be dragged, and the function that applies the current locks to an order.
 */
function useResolvedColumnOrder<TData>({
  columns,
  columnReorder,
  columnVisibility,
  isGrouped,
  pinFirstColumn,
  savedOrder
}: ResolvedColumnOrderParams<TData>) {
  const isEnabled = Boolean(columnReorder)
  const columnIds = useMemo(() => extractTanStackColumnIds(columns), [columns])
  const lockedStart = columnReorder?.lockedStart ?? 0
  const lockedEnd = columnReorder?.lockedEnd ?? 0
  const resolveOrder = useCallback(
    (order: ColumnOrderState) =>
      normalizeColumnOrder(columnIds, order, { lockedStart, lockedEnd }),
    [columnIds, lockedStart, lockedEnd]
  )

  const resolved = useMemo(() => {
    if (!isEnabled) {
      return { columnOrder: EMPTY_ORDER, movableIds: NO_MOVABLE_IDS }
    }
    const columnOrder = resolveOrder(savedOrder)
    if (isGrouped) {
      return { columnOrder, movableIds: NO_MOVABLE_IDS }
    }
    // The pinned column is the first visible one in the current order, so
    // every column up to it is locked: hidden ones before it keep it first
    // when they are shown again. Locking by position in the current order
    // (not the definitions) keeps hiding a column from reordering the rest.
    const pinnedIndex = pinFirstColumn
      ? columnOrder.findIndex((id) => columnVisibility[id] !== false)
      : -1
    const { movable } = splitColumnIds(columnOrder, {
      lockedStart: Math.max(lockedStart, pinnedIndex + 1),
      lockedEnd
    })
    return { columnOrder, movableIds: new Set(movable) }
  }, [
    isEnabled,
    isGrouped,
    resolveOrder,
    savedOrder,
    lockedStart,
    lockedEnd,
    pinFirstColumn,
    columnVisibility
  ])
  return { ...resolved, resolveOrder }
}

/** Places the ghost at the pointer on the render that first shows it. */
function useInitialGhostPlacement(
  isGhostShown: boolean,
  ghostRef: RefObject<HTMLDivElement | null>,
  pointerRef: RefObject<{ x: number; y: number }>,
  dragBoundsRef: RefObject<Element | null>
) {
  useLayoutEffect(() => {
    if (isGhostShown) {
      const { x, y } = pointerRef.current
      moveColumnDragGhost(
        ghostRef.current,
        x,
        y,
        dragBoundsRef.current?.getBoundingClientRect()
      )
    }
  }, [isGhostShown, ghostRef, pointerRef, dragBoundsRef])
}

/** A ref that always holds the latest committed `value`, for use in event handlers. */
function useLatestRef<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  }, [value])
  return ref
}

/**
 * Plays the swap slide recorded in `pendingShiftRef` once the new
 * `columnOrder` is laid out, then clears it.
 */
function usePendingColumnShift(
  pendingShiftRef: RefObject<PendingShift | null>,
  columnOrder: ColumnOrderState,
  scrollContainerRef: RefObject<HTMLDivElement | null>
) {
  useLayoutEffect(() => {
    const pendingShift = pendingShiftRef.current
    if (!pendingShift) {
      return
    }
    pendingShiftRef.current = null
    animateColumnShift(
      pendingShift.row,
      pendingShift.before,
      scrollContainerRef.current
    )
  }, [pendingShiftRef, columnOrder, scrollContainerRef])
}

/**
 * Owns the column order and the header drag gesture. Disabled (definition
 * order, nothing draggable) unless `columnReorder` is given, and nothing is
 * draggable while rows are grouped, since grouping moves the grouped columns
 * to the front. While dragging, a chip with the column name follows the
 * pointer within the table and turns red over locked columns; columns slide
 * into place as the pointer crosses them, and holding the pointer near an
 * edge keeps scrolling. `onColumnOrderChange` fires once per drop, and on
 * `reportDefaultColumnOrder`, with the full order of the `columns` ids.
 */
export function useColumnReorder<TData>({
  columns,
  columnReorder,
  columnVisibility,
  isGrouped,
  pinFirstColumn,
  initialColumnOrder,
  onColumnOrderChange,
  scrollContainerRef
}: UseColumnReorderParams<TData>) {
  const [savedOrder, setSavedOrder] = useState<ColumnOrderState>(
    () => initialColumnOrder ?? EMPTY_ORDER
  )
  const [dragGhost, setDragGhost] = useState<ColumnDragGhostState | null>(null)
  const [draggingColumnId, setDraggingColumnId] = useState<string>()
  const ghostRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const dragBoundsRef = useRef<Element | null>(null)
  /** Ends the active drag, keeping and reporting the order reached so far. */
  const endDragRef = useRef<(() => void) | null>(null)
  const pendingShiftRef = useRef<PendingShift | null>(null)

  const onColumnOrderChangeRef = useLatestRef(onColumnOrderChange)

  useEffect(() => () => endDragRef.current?.(), [])

  const isEnabled = Boolean(columnReorder)
  const { columnOrder, movableIds, resolveOrder } = useResolvedColumnOrder({
    columns,
    columnReorder,
    columnVisibility,
    isGrouped,
    pinFirstColumn,
    savedOrder
  })

  useInitialGhostPlacement(
    dragGhost !== null,
    ghostRef,
    pointerRef,
    dragBoundsRef
  )

  usePendingColumnShift(pendingShiftRef, columnOrder, scrollContainerRef)

  const handleColumnOrderChange: OnChangeFn<ColumnOrderState> = useCallback(
    (updater) => setSavedOrder(functionalUpdate(updater, columnOrder)),
    [columnOrder]
  )

  const reportDefaultColumnOrder = () =>
    onColumnOrderChangeRef.current?.(resolveOrder(EMPTY_ORDER))

  const movableIdsRef = useLatestRef(movableIds)
  const resolveOrderRef = useLatestRef(resolveOrder)

  const isColumnMovable = (columnId: string) => movableIds.has(columnId)

  const startColumnDrag = (
    columnId: string,
    event: ReactMouseEvent<HTMLElement>
  ) => {
    const header = event.currentTarget
    const target = event.target as Element
    const isOwnTarget = header.contains(target)
    const row = header.parentElement
    if (
      event.button !== PRIMARY_BUTTON ||
      !isOwnTarget ||
      !row ||
      !movableIds.has(columnId) ||
      target.closest(NON_DRAG_TARGETS)
    ) {
      return
    }

    const startX = event.clientX
    let pointerX = startX
    let order = columnOrder
    let isDragging = false
    let edgeScrollFrame = 0

    // Read at each move, so locks changed by a re-render mid-drag apply at
    // once; if the dragged column itself got locked, every target is blocked.
    const isLockedTarget = (targetId: string | null) =>
      targetId !== null &&
      ![targetId, columnId].every((id) => movableIdsRef.current.has(id))

    const retarget = (
      clientX: number,
      direction: number,
      isEdgeScrolling = false
    ) => {
      const bounds = dragBoundsRef.current?.getBoundingClientRect()
      const pointerTargetX = bounds
        ? clamp(clientX, bounds.left, bounds.right - 1)
        : clientX
      const isOverLocked = isLockedTarget(
        findHeaderColumnIdAt(row, pointerTargetX)
      )
      setDragGhost((ghost) =>
        ghost && ghost.isBlocked !== isOverLocked
          ? { ...ghost, isBlocked: isOverLocked }
          : ghost
      )
      const targetId = findHeaderColumnIdAt(
        row,
        isEdgeScrolling
          ? besideStickyHeaderX(row, pointerTargetX, direction)
          : pointerTargetX
      )
      if (!targetId || targetId === columnId || isLockedTarget(targetId)) {
        return
      }
      // Locks or columns changed by a re-render mid-drag apply to the
      // gesture's order too, so it stays the order the table displays.
      const current = resolveOrderRef.current(order)
      const next = moveColumnIdToward(current, columnId, targetId, direction)
      if (next === current) {
        return
      }
      pendingShiftRef.current = { row, before: measureColumnPositions(row) }
      order = next
      setSavedOrder(order)
    }

    // Scrolling moves the columns under a still pointer, which reads as the
    // pointer travelling in the scroll direction. The edge zone is often
    // under a locked sticky column, so the dragged column follows the scroll
    // to the cell beside it instead of stalling while the ghost shows red.
    const edgeScroll = () => {
      const direction = scrollNearEdge(
        scrollContainerRef.current,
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

    const handleMove = (moveEvent: MouseEvent) => {
      // A release outside the window (e.g. after switching apps) never
      // reaches it as `mouseup`.
      // eslint-disable-next-line sonarjs/bitwise-operators -- `buttons` is a bitmask
      if (!(moveEvent.buttons & PRIMARY_BUTTON_HELD)) {
        finishDrag(false)
        return
      }
      const { clientX, clientY } = moveEvent
      pointerRef.current = { x: clientX, y: clientY }
      if (!isDragging) {
        if (Math.abs(clientX - startX) < DRAG_START_THRESHOLD) {
          return
        }
        isDragging = true
        document.documentElement.classList.add(styles.columnDragging)
        dragBoundsRef.current = header.closest(DRAG_BOUNDS_SELECTOR)
        setDraggingColumnId(columnId)
        setDragGhost({
          label: getHeaderLabel(header, columnId),
          isBlocked: false
        })
      }
      moveColumnDragGhost(
        ghostRef.current,
        clientX,
        clientY,
        dragBoundsRef.current?.getBoundingClientRect()
      )
      const direction = Math.sign(clientX - pointerX)
      pointerX = clientX
      retarget(clientX, direction)
      if (!edgeScrollFrame) {
        edgeScrollFrame = requestAnimationFrame(edgeScroll)
      }
    }

    const endDrag = () => {
      cancelAnimationFrame(edgeScrollFrame)
      window.removeEventListener(DOM_EVENTS.MOUSEMOVE, handleMove)
      window.removeEventListener(DOM_EVENTS.MOUSEUP, handleUp)
      window.removeEventListener(DOM_EVENTS.BLUR, handleBlur)
      document.documentElement.classList.remove(styles.columnDragging)
      setDragGhost(null)
      setDraggingColumnId(undefined)
      endDragRef.current = null
    }

    function finishDrag(isClickFollowing: boolean) {
      endDrag()
      if (!isDragging) {
        return
      }
      if (isClickFollowing) {
        suppressNextClick()
      }
      if (order !== columnOrder) {
        onColumnOrderChangeRef.current?.(resolveOrderRef.current(order))
      }
    }

    function handleUp() {
      finishDrag(true)
    }

    function handleBlur() {
      finishDrag(false)
    }

    endDragRef.current?.()
    endDragRef.current = handleBlur
    window.addEventListener(DOM_EVENTS.MOUSEMOVE, handleMove)
    window.addEventListener(DOM_EVENTS.MOUSEUP, handleUp)
    window.addEventListener(DOM_EVENTS.BLUR, handleBlur)
  }

  return {
    columnOrder: isEnabled ? columnOrder : undefined,
    dragGhost,
    draggingColumnId,
    ghostRef,
    handleColumnOrderChange,
    isColumnMovable,
    reportDefaultColumnOrder,
    startColumnDrag: isEnabled ? startColumnDrag : undefined
  }
}
