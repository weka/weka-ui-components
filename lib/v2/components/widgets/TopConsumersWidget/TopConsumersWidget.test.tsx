import type { TopConsumersColumn } from './types'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { TOP_CONSUMERS_METRICS } from './topConsumersConsts'
import { TopConsumersWidget } from './TopConsumersWidget'

const WIDGET_TEST_ID = 'top-consumers'
const CUSTOM_GRADIENT = { start: 'rgb(1, 2, 3)', end: 'rgb(4, 5, 6)' }
const SMALL = 1
const MEDIUM = 10
const LARGE = 30
const PERCENT = 100
const SHARE = 0.846
const SHARE_PERCENT = 85
const HALF_SHARE = 0.5
const COLUMN_COUNT = 3
const REQUESTS = 3478
const PAGE_ROWS = 4
const RANKED = 5

const formatValue = (value: number) => `${value} units`

const column = (
  overrides: Partial<TopConsumersColumn> = {}
): TopConsumersColumn => ({
  key: 'filesystems',
  title: 'Top Filesystems',
  items: [
    { name: 'small', value: SMALL },
    { name: 'large', value: LARGE },
    { name: 'medium', value: MEDIUM }
  ],
  formatValue,
  ...overrides
})

const renderWidget = (
  columns: TopConsumersColumn[] = [column()],
  props: Partial<Parameters<typeof TopConsumersWidget>[0]> = {}
) =>
  render(
    <TopConsumersWidget
      columns={columns}
      dataTestId={WIDGET_TEST_ID}
      metric={TOP_CONSUMERS_METRICS.THROUGHPUT}
      onMetricChange={vi.fn()}
      {...props}
    />
  )

describe('TopConsumersWidget', () => {
  it('renders the title and a metric toggle that reports changes', () => {
    const onMetricChange = vi.fn()
    renderWidget([column()], { onMetricChange })

    expect(
      screen.getByRole('heading', { name: 'Top Consumers' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'IOPS' }))

    expect(onMetricChange).toHaveBeenCalledWith(TOP_CONSUMERS_METRICS.IOPS)
  })

  it('pages through the rows maxItems at a time with the chevrons', () => {
    const items = Array.from({ length: RANKED }, (_, index) => ({
      name: `entity-${index}`,
      value: RANKED - index
    }))
    renderWidget([column({ items, shareOfTotal: SHARE, shareLabel: 'all' })])
    const card = screen.getByTestId(`${WIDGET_TEST_ID}-filesystems`)

    expect(within(card).getAllByRole('listitem')).toHaveLength(PAGE_ROWS)
    expect(
      within(card).getByRole('button', { name: 'Previous page' })
    ).toBeDisabled()

    fireEvent.click(within(card).getByRole('button', { name: 'Next page' }))

    expect(within(card).getAllByRole('listitem')).toHaveLength(1)
    expect(within(card).getByText('entity-4')).toBeInTheDocument()
    expect(
      within(card).getByRole('button', { name: 'Next page' })
    ).toBeDisabled()
    expect(
      within(card).getByText(`Top ${RANKED} = ${SHARE_PERCENT}% of all`)
    ).toBeInTheDocument()
  })

  it('keeps a page in range when maxItems grows', () => {
    const items = Array.from({ length: RANKED }, (_, index) => ({
      name: `entity-${index}`,
      value: RANKED - index
    }))
    const { rerender } = renderWidget([column({ items })], { maxItems: 2 })
    const card = () => screen.getByTestId(`${WIDGET_TEST_ID}-filesystems`)
    fireEvent.click(within(card()).getByRole('button', { name: 'Next page' }))
    fireEvent.click(within(card()).getByRole('button', { name: 'Next page' }))

    rerender(
      <TopConsumersWidget
        columns={[column({ items })]}
        dataTestId={WIDGET_TEST_ID}
        maxItems={PAGE_ROWS}
        metric={TOP_CONSUMERS_METRICS.THROUGHPUT}
        onMetricChange={vi.fn()}
      />
    )

    expect(within(card()).getAllByRole('listitem')).toHaveLength(1)
    expect(
      within(card()).getByRole('button', { name: 'Previous page' })
    ).toBeEnabled()
  })

  it('lists rows sorted descending, maxItems per page, with formatted values', () => {
    renderWidget([column()], { maxItems: 2 })

    const rows = within(
      screen.getByTestId(`${WIDGET_TEST_ID}-filesystems`)
    ).getAllByRole('listitem')

    expect(rows.map((row) => row.textContent)).toEqual([
      `large${LARGE} units`,
      `medium${MEDIUM} units`
    ])
  })

  it('scales each bar to the largest value and reveals the gradient to that point', () => {
    renderWidget()

    const bars = screen.getAllByTestId(`${WIDGET_TEST_ID}-filesystems-bar`)

    expect(bars.map((bar) => bar.style.width)).toEqual([
      `${PERCENT}%`,
      `${(MEDIUM / LARGE) * PERCENT}%`,
      `${(SMALL / LARGE) * PERCENT}%`
    ])
    expect(bars.map((bar) => bar.style.backgroundSize)).toEqual([
      `${PERCENT}% 100%`,
      `${(LARGE / MEDIUM) * PERCENT}% 100%`,
      `${(LARGE / SMALL) * PERCENT}% 100%`
    ])
  })

  it('uses a distinct default gradient per column and honours an override', () => {
    renderWidget([
      column({ key: 'first' }),
      column({ key: 'second' }),
      column({ key: 'third', gradient: CUSTOM_GRADIENT })
    ])

    const fills = ['first', 'second', 'third'].map(
      (key) =>
        screen.getAllByTestId(`${WIDGET_TEST_ID}-${key}-bar`)[0].style
          .background
    )

    expect(new Set(fills).size).toBe(COLUMN_COUNT)
    expect(fills[2]).toContain(CUSTOM_GRADIENT.start)
    expect(fills[2]).toContain(CUSTOM_GRADIENT.end)
  })

  it('shows the share footer only when share and label are both known', () => {
    renderWidget([
      column({
        key: 'with',
        shareOfTotal: SHARE,
        shareLabel: 'tenant throughput'
      }),
      column({ key: 'without', shareOfTotal: 0.5 })
    ])

    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-with`)).getByText(
        `Top 3 = ${SHARE_PERCENT}% of tenant throughput`
      )
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-without`)).queryByText(
        /Top 3/
      )
    ).not.toBeInTheDocument()
  })

  it('renders a badge and secondary values when provided', () => {
    renderWidget([
      column({
        key: 's3',
        title: 'Top S3 Buckets',
        badge: 'NEW',
        items: [
          { name: 'bucket', value: REQUESTS, secondaryValue: HALF_SHARE }
        ],
        formatSecondaryValue: (value) => `${value} GB/s`
      })
    ])

    const card = screen.getByTestId(`${WIDGET_TEST_ID}-s3`)

    expect(within(card).getByText('NEW')).toBeInTheDocument()
    expect(within(card).getByText(`${HALF_SHARE} GB/s`)).toBeInTheDocument()
  })

  it('renders a quick link only for columns that can navigate', () => {
    const onNavigate = vi.fn()
    renderWidget([
      column({ key: 'linked', onNavigate }),
      column({ key: 'plain' })
    ])

    fireEvent.click(
      screen.getByRole('button', { name: 'Open Top Filesystems' })
    )

    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-plain`)).queryByRole(
        'button',
        { name: /^Open/ }
      )
    ).not.toBeInTheDocument()
  })

  it('renders loading, error and empty states per column without a share footer', () => {
    const share = { shareOfTotal: SHARE, shareLabel: 'tenant throughput' }
    renderWidget([
      column({ key: 'loading', isLoading: true, ...share }),
      column({ key: 'error', isError: true, ...share }),
      column({
        key: 'empty',
        items: [],
        emptyMessage: 'Not available yet',
        ...share
      })
    ])

    expect(screen.queryByText(/of tenant throughput/)).not.toBeInTheDocument()

    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-loading`)).queryByRole(
        'list'
      )
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-error`)).queryByRole('list')
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId(`${WIDGET_TEST_ID}-empty`)).getByText(
        'Not available yet'
      )
    ).toBeInTheDocument()
  })
})
