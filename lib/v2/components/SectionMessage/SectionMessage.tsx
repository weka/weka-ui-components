import clsx from 'clsx'

import { InfoIcon, WarningCircleIcon, WarningIcon } from '../../icons'

import styles from './sectionMessage.module.scss'

export const SECTION_MESSAGE_VARIANTS = {
  INFO: 'info',
  WARNING: 'warning',
  ERROR: 'error'
} as const

export type SectionMessageVariant =
  (typeof SECTION_MESSAGE_VARIANTS)[keyof typeof SECTION_MESSAGE_VARIANTS]

const DEFAULT_ICON_SIZE = 24
const COMPACT_ICON_SIZE = 16

const VARIANT_CLASS: Record<SectionMessageVariant, string | undefined> = {
  [SECTION_MESSAGE_VARIANTS.INFO]: undefined,
  [SECTION_MESSAGE_VARIANTS.WARNING]: styles.warning,
  [SECTION_MESSAGE_VARIANTS.ERROR]: styles.error
}

function renderIcon(variant: SectionMessageVariant, size: number) {
  if (variant === SECTION_MESSAGE_VARIANTS.WARNING) {
    return <WarningIcon size={size} />
  }
  if (variant === SECTION_MESSAGE_VARIANTS.ERROR) {
    return (
      <WarningCircleIcon
        filled
        size={size}
      />
    )
  }
  return (
    <InfoIcon
      height={size}
      width={size}
    />
  )
}

export interface SectionMessageProps {
  message: string
  label?: string
  variant?: SectionMessageVariant
  /** Dialog density: smaller icon and text, full width instead of fit-content. */
  compact?: boolean
  extraClass?: string
}

export function SectionMessage({
  message,
  label,
  variant = SECTION_MESSAGE_VARIANTS.INFO,
  compact = false,
  extraClass
}: Readonly<SectionMessageProps>) {
  const iconSize = compact ? COMPACT_ICON_SIZE : DEFAULT_ICON_SIZE

  return (
    <div
      className={clsx(
        styles.callout,
        compact && styles.compact,
        VARIANT_CLASS[variant],
        extraClass
      )}
    >
      <span className={styles.icon}>{renderIcon(variant, iconSize)}</span>
      <div className={styles.body}>
        {label ? <span className={styles.label}>{label}</span> : null}
        <p className={styles.message}>{message}</p>
      </div>
    </div>
  )
}
