import type { PendingColumnShift } from '../columnDragGesture'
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

import { extractTanStackColumnIds } from '../../tableUtils'
import { animateColumnShift, moveColumnDragGhost } from '../columnDragDom'
import { PRIMARY_BUTTON, startColumnDragGesture } from '../columnDragGesture'
import { normalizeColumnOrder, splitColumnIds } from '../columnOrder'

import styles from '../table.module.scss'

const FOCUSABLE_SELECTOR = '[tabindex]'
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
  pendingShiftRef: RefObject<PendingColumnShift | null>,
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
  const pendingShiftRef = useRef<PendingColumnShift | null>(null)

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
    (updater) =>
      setSavedOrder((saved) => functionalUpdate(updater, resolveOrder(saved))),
    [resolveOrder]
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
    const row = header.parentElement
    if (
      event.button !== PRIMARY_BUTTON ||
      !header.contains(target) ||
      !row ||
      !movableIds.has(columnId) ||
      target.closest(NON_DRAG_TARGETS)
    ) {
      return
    }
    // Without this the drag would also select header text, or start the
    // browser's own drag of selected text, which stops the mouse events.
    // That also skips focusing the sort label, so focus it here.
    event.preventDefault()
    const focusTarget = target.closest<HTMLElement>(FOCUSABLE_SELECTOR)
    if (focusTarget && header.contains(focusTarget)) {
      focusTarget.focus({ preventScroll: true })
    }

    endDragRef.current?.()
    endDragRef.current = startColumnDragGesture({
      columnId,
      header,
      row,
      startX: event.clientX,
      startOrder: columnOrder,
      scrollContainerRef,
      ghostRef,
      pointerRef,
      dragBoundsRef,
      pendingShiftRef,
      movableIdsRef,
      resolveOrderRef,
      onColumnOrderChangeRef,
      setSavedOrder,
      setDragGhost,
      setDraggingColumnId
    })
  }

  return {
    columnOrder: isEnabled ? columnOrder : undefined,
    dragGhost,
    draggingColumnId,
    ghostRef,
    handleColumnOrderChange,
    isColumnMovable,
    reportDefaultColumnOrder: isEnabled ? reportDefaultColumnOrder : undefined,
    startColumnDrag: isEnabled ? startColumnDrag : undefined
  }
}
