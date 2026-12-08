import { describe, expect, it } from 'vitest'

import { insertTags, splitTags } from './tagsBoxUtils'

const LONG_SPACE_RUN_LENGTH = 100_000
const SPLIT_TIME_LIMIT_MS = 500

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

  it('splits a long run of spaces quickly', () => {
    const spaces = ' '.repeat(LONG_SPACE_RUN_LENGTH)
    const startedAt = performance.now()

    expect(splitTags(`a${spaces}b, c`)).toEqual([`a${spaces}b`, 'c'])
    expect(performance.now() - startedAt).toBeLessThan(SPLIT_TIME_LIMIT_MS)
  })

  it('removes the spaces around pasted tags at both ends', () => {
    expect(splitTags(' +error, -debug ')).toEqual(['+error', '-debug'])
  })

  it('keeps the spaces of a single tag', () => {
    expect(splitTags(' error ')).toEqual([' error '])
  })
})
