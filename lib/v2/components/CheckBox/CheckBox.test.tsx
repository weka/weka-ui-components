import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Checkbox } from './CheckBox'

vi.mock('../../icons', () => ({
  CheckboxCheckedIcon: (props: Record<string, unknown>) => (
    <svg
      data-testid='checkbox-checked-icon'
      {...props}
    />
  ),
  CheckboxUncheckedIcon: (props: Record<string, unknown>) => (
    <svg
      data-testid='checkbox-unchecked-icon'
      {...props}
    />
  ),
  CheckboxPartialIcon: (props: Record<string, unknown>) => (
    <svg
      data-testid='checkbox-partial-icon'
      {...props}
    />
  )
}))

describe('Checkbox', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Rendering', () => {
    it('renders unchecked icon when checked is false', () => {
      render(
        <Checkbox
          checked={false}
          onChange={vi.fn()}
        />
      )
      expect(screen.getByTestId('checkbox-unchecked-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-checked-icon')
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-partial-icon')
      ).not.toBeInTheDocument()
    })

    it('renders checked icon when checked is true', () => {
      render(
        <Checkbox
          checked
          onChange={vi.fn()}
        />
      )
      expect(screen.getByTestId('checkbox-checked-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-unchecked-icon')
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-partial-icon')
      ).not.toBeInTheDocument()
    })

    it('renders partial icon when partiallyChecked is true', () => {
      render(
        <Checkbox
          checked={false}
          onChange={vi.fn()}
          partiallyChecked
        />
      )
      expect(screen.getByTestId('checkbox-partial-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-unchecked-icon')
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-checked-icon')
      ).not.toBeInTheDocument()
    })

    it('renders partial icon over checked icon when both are true', () => {
      render(
        <Checkbox
          checked
          onChange={vi.fn()}
          partiallyChecked
        />
      )
      expect(screen.getByTestId('checkbox-partial-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-checked-icon')
      ).not.toBeInTheDocument()
    })

    it('renders with data-testid="custom-checkbox"', () => {
      render(
        <Checkbox
          checked={false}
          onChange={vi.fn()}
        />
      )
      expect(screen.getByTestId('custom-checkbox')).toBeInTheDocument()
    })

    it('applies wrapperClass when provided', () => {
      render(
        <Checkbox
          checked={false}
          onChange={vi.fn()}
          wrapperClass='custom-class'
        />
      )
      const checkbox = screen.getByTestId('custom-checkbox')
      expect(checkbox).toHaveClass('custom-class')
    })
  })

  describe('User Interactions', () => {
    it('calls onChange with true when unchecked checkbox is clicked', () => {
      const handleChange = vi.fn()
      render(
        <Checkbox
          checked={false}
          onChange={handleChange}
        />
      )

      fireEvent.click(screen.getByTestId('custom-checkbox'))

      expect(handleChange).toHaveBeenCalledTimes(1)
      expect(handleChange).toHaveBeenCalledWith(true)
    })

    it('calls onChange with false when checked checkbox is clicked', () => {
      const handleChange = vi.fn()
      render(
        <Checkbox
          checked
          onChange={handleChange}
        />
      )

      fireEvent.click(screen.getByTestId('custom-checkbox'))

      expect(handleChange).toHaveBeenCalledTimes(1)
      expect(handleChange).toHaveBeenCalledWith(false)
    })

    it('stops event propagation when clicked', () => {
      const handleChange = vi.fn()
      const parentClick = vi.fn()

      render(
        <div onClick={parentClick}>
          <Checkbox
            checked={false}
            onChange={handleChange}
          />
        </div>
      )

      fireEvent.click(screen.getByTestId('custom-checkbox'))

      expect(handleChange).toHaveBeenCalledTimes(1)
      expect(parentClick).not.toHaveBeenCalled()
    })
  })

  describe('Icon State Transitions', () => {
    it('updates icon when checked state changes', () => {
      const handleChange = vi.fn()
      const { rerender } = render(
        <Checkbox
          checked={false}
          onChange={handleChange}
        />
      )

      expect(screen.getByTestId('checkbox-unchecked-icon')).toBeInTheDocument()

      rerender(
        <Checkbox
          checked
          onChange={handleChange}
        />
      )

      expect(screen.getByTestId('checkbox-checked-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-unchecked-icon')
      ).not.toBeInTheDocument()
    })

    it('updates icon when partiallyChecked state changes', () => {
      const handleChange = vi.fn()
      const { rerender } = render(
        <Checkbox
          checked={false}
          onChange={handleChange}
        />
      )

      expect(screen.getByTestId('checkbox-unchecked-icon')).toBeInTheDocument()

      rerender(
        <Checkbox
          checked={false}
          onChange={handleChange}
          partiallyChecked
        />
      )

      expect(screen.getByTestId('checkbox-partial-icon')).toBeInTheDocument()
      expect(
        screen.queryByTestId('checkbox-unchecked-icon')
      ).not.toBeInTheDocument()
    })
  })
})

describe('Checkbox - disabled', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not call onChange when clicked while disabled', () => {
    const handleChange = vi.fn()
    render(
      <Checkbox
        checked
        disabled
        onChange={handleChange}
      />
    )

    fireEvent.click(screen.getByTestId('custom-checkbox'))

    expect(handleChange).not.toHaveBeenCalled()
  })

  it('does not call onChange on keyboard activation while disabled', () => {
    const handleChange = vi.fn()
    render(
      <Checkbox
        checked
        disabled
        onChange={handleChange}
      />
    )

    const checkbox = screen.getByTestId('custom-checkbox')
    fireEvent.keyDown(checkbox, { key: ' ' })
    fireEvent.keyDown(checkbox, { key: 'Enter' })

    expect(handleChange).not.toHaveBeenCalled()
  })

  it('exposes the disabled state through aria-disabled and tabIndex', () => {
    render(
      <Checkbox
        checked
        disabled
        onChange={vi.fn()}
      />
    )

    const checkbox = screen.getByTestId('custom-checkbox')
    expect(checkbox).toHaveAttribute('aria-disabled', 'true')
    expect(checkbox).toHaveAttribute('tabindex', '-1')
  })

  describe('Label', () => {
    const LABEL = 'I have read the warning'

    it('names the checkbox with its label', () => {
      render(
        <Checkbox
          checked={false}
          label={LABEL}
          onChange={vi.fn()}
        />
      )
      expect(screen.getByRole('checkbox', { name: LABEL })).toBeInTheDocument()
    })

    it('toggles when the label is clicked', () => {
      const onChange = vi.fn()
      render(
        <Checkbox
          checked={false}
          label={LABEL}
          onChange={onChange}
        />
      )
      fireEvent.click(screen.getByText(LABEL))
      expect(onChange).toHaveBeenCalledWith(true)
    })

    it('does not toggle from the label when disabled', () => {
      const onChange = vi.fn()
      render(
        <Checkbox
          checked={false}
          disabled
          label={LABEL}
          onChange={onChange}
        />
      )
      fireEvent.click(screen.getByText(LABEL))
      expect(onChange).not.toHaveBeenCalled()
    })
  })
})
