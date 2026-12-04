import type { TagsBoxProps } from './TagsBox'
import type { Meta, StoryObj } from '@storybook/react'

import { useState } from 'react'

import { default as TagsBoxComponent } from './TagsBox'

const meta: Meta<typeof TagsBoxComponent> = {
  component: TagsBoxComponent,
  title: 'Components/inputs/TagsBox'
}
export default meta

type Story = StoryObj<typeof TagsBoxComponent>

function TagsBoxComponentWithState({
  value: initialValue,
  ...args
}: Readonly<TagsBoxProps>) {
  const [value, setValue] = useState<string[]>(initialValue ?? [])
  const handleOnChange = (newValue: string[]) => {
    setValue(newValue)
  }
  return (
    <TagsBoxComponent
      {...args}
      label='Tagsbox Label'
      onChange={handleOnChange}
      value={value}
    />
  )
}

export const Default: Story = {
  args: {},
  render: (args: TagsBoxProps) => <TagsBoxComponentWithState {...args} />
}

export const Editable: Story = {
  args: {
    value: ['first', 'second', 'a tag long enough to be cut off at the end'],
    isEditable: true,
    info: 'Click a tag to edit it'
  },
  render: (args: TagsBoxProps) => <TagsBoxComponentWithState {...args} />
}

export const CustomTagTooltip: Story = {
  args: {
    value: ['error', 'debug'],
    getTagTooltip: (tag: string) => `Lines that contain "${tag}"`
  },
  render: (args: TagsBoxProps) => <TagsBoxComponentWithState {...args} />
}
