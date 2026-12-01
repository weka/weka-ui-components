import type { Meta, StoryObj } from '@storybook/react'

import { useState } from 'react'

import { NOOP } from '#v2/utils/consts'

import { Checkbox } from './CheckBox'

const meta: Meta<typeof Checkbox> = {
  title: 'v2/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
  argTypes: {
    checked: { control: 'boolean' },
    partiallyChecked: { control: 'boolean' }
  }
}

export default meta
type Story = StoryObj<typeof Checkbox>

export const Interactive: Story = {
  args: {
    checked: false,
    partiallyChecked: true
  },

  render: function InteractiveCheckbox() {
    const [checked, setChecked] = useState(false)
    return (
      <Checkbox
        checked={checked}
        onChange={setChecked}
      />
    )
  }
}

export const WithLabel: Story = {
  args: {
    checked: true,
    label: 'I understand this erases the node',
    onChange: NOOP
  }
}

export const Unchecked: Story = {
  args: {
    checked: false,
    onChange: NOOP
  }
}

export const Checked: Story = {
  args: {
    checked: true,
    onChange: NOOP
  }
}

export const PartiallyChecked: Story = {
  args: {
    checked: false,
    partiallyChecked: true,
    onChange: NOOP
  }
}

export const AllStates: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <Checkbox
          checked={false}
          onChange={NOOP}
        />
        <div style={{ marginTop: '8px', fontSize: '12px' }}>Unchecked</div>
      </div>
      <div style={{ textAlign: 'center' }}>
        <Checkbox
          checked
          onChange={NOOP}
        />
        <div style={{ marginTop: '8px', fontSize: '12px' }}>Checked</div>
      </div>
      <div style={{ textAlign: 'center' }}>
        <Checkbox
          checked={false}
          onChange={NOOP}
          partiallyChecked
        />
        <div style={{ marginTop: '8px', fontSize: '12px' }}>Partial</div>
      </div>
    </div>
  )
}
