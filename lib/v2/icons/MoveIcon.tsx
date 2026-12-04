const DEFAULT_SIZE = 14

export interface MoveIconProps {
  extraClass?: string
  color?: string
  width?: number
  height?: number
}

export function MoveIcon({
  extraClass,
  color = 'currentColor',
  width = DEFAULT_SIZE,
  height = DEFAULT_SIZE
}: Readonly<MoveIconProps>) {
  return (
    <svg
      className={extraClass}
      fill='none'
      height={height}
      viewBox='0 0 14 14'
      width={width}
      xmlns='http://www.w3.org/2000/svg'
    >
      <path
        d='M7 1.5V12.5M1.5 7H12.5M5.5 3L7 1.5L8.5 3M5.5 11L7 12.5L8.5 11M3 5.5L1.5 7L3 8.5M11 5.5L12.5 7L11 8.5'
        stroke={color}
        strokeLinecap='round'
        strokeLinejoin='round'
        strokeWidth={1.2}
      />
    </svg>
  )
}
