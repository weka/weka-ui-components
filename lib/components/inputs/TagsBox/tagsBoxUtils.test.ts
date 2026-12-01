import { describe, expect, it } from 'vitest'

import { insertTags, splitTags } from './tagsBoxUtils'

describe('insertTags', () => {
  it('appends a new tag at the end', () => {
    expect(insertTags(['a', 'b'], 'c', 2)).toEqual(['a', 'b', 'c'])
  })

  it('splits comma-separated input into several tags', () => {
    expect(insertTags(['a'], 'b,,c', 1)).toEqual(['a', 'b', 'c'])
  })

  it('replaces an edited tag in place', () => {
    expect(insertTags(['a', 'b', 'c'], 'x', 1, 1)).toEqual(['a', 'x', 'c'])
  })

  it('removes spaces around commas in pasted tags', () => {
    expect(insertTags(['a'], 'b, c', 1)).toEqual(['a', 'b', 'c'])
  })

  it('drops repeated tags, keeping the first occurrence', () => {
    expect(insertTags(['a', 'b', 'c'], 'c', 0, 1)).toEqual(['c', 'b'])
  })
})

describe('splitTags', () => {
  it('removes spaces around commas and drops blank tags', () => {
    expect(splitTags('+error, -debug ,, ')).toEqual(['+error', '-debug'])
  })

  it('keeps the spaces of a single tag', () => {
    expect(splitTags(' error ')).toEqual([' error '])
  })
})
