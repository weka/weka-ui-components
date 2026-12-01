import type { Meta, StoryObj } from '@storybook/react'

import { NOOP } from '#v2/utils/consts'

import { DownloadIcon } from '../../icons'
import { Button, BUTTON_VARIANTS } from './Button'

const meta: Meta<typeof Button> = {
  title: 'v2/Button',
  component: Button,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'radio',
      options: ['primary', 'secondary']
    },
    disabled: { control: 'boolean' },
    isRounded: { control: 'boolean' }
  }
}

export default meta
type Story = StoryObj<typeof Button>

export const Primary: Story = {
  args: {
    children: 'Primary Button',
    variant: 'primary',
    onClick: NOOP
  }
}

export const Secondary: Story = {
  args: {
    children: 'Secondary Button',
    variant: 'secondary',
    onClick: NOOP
  }
}

export const Disabled: Story = {
  args: {
    children: 'Disabled Button',
    disabled: true,
    onClick: NOOP
  }
}

export const Rounded: Story = {
  args: {
    children: 'Rounded',
    isRounded: true,
    onClick: NOOP
  }
}

export const WithSizedIcon: Story = {
  args: {
    children: 'Download',
    Icon: DownloadIcon,
    iconSize: 14,
    variant: BUTTON_VARIANTS.SECONDARY,
    onClick: NOOP
  }
}
