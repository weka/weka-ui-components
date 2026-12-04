import type { RefObject } from 'react'

import { createPortal } from 'react-dom'
import clsx from 'clsx'

import { MoveIcon } from '../../../icons'

import styles from './table.module.scss'

export interface ColumnDragGhostState {
  label: string
  /** The pointer is over a locked column, where the dragged one cannot go. */
  isBlocked: boolean
}

interface ColumnDragGhostProps {
  /** `null` when no column is being dragged. */
  readonly ghost: ColumnDragGhostState | null
  readonly ghostRef: RefObject<HTMLDivElement | null>
}

/**
 * The column name chip that follows the pointer while a column is dragged,
 * over a transparent full-page layer that keeps the rest of the app (hover
 * states, tooltips, menus) from reacting to the pointer during the drag.
 */
export function ColumnDragGhost({
  ghost,
  ghostRef
}: Readonly<ColumnDragGhostProps>) {
  if (!ghost) {
    return null
  }
  return createPortal(
    <>
      <div
        className={styles.columnDragOverlay}
        data-testid='column-drag-overlay'
      />
      <div
        ref={ghostRef}
        data-testid='column-drag-ghost'
        className={clsx(styles.columnDragGhost, {
          [styles.columnDragGhostBlocked]: ghost.isBlocked
        })}
      >
        <MoveIcon />
        <span className={styles.columnDragGhostLabel}>{ghost.label}</span>
      </div>
    </>,
    document.body
  )
}
