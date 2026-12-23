import { describe, expect, it } from 'vitest'

import { shareLinks } from './share'

const url = 'https://example.com/doorstep/#near=gym,park&walk=500'
const hrefOf = (label: string): URL => new URL(shareLinks(url).find((link) => link.label === label)?.href ?? '')

describe('shareLinks', () => {
  it.each([
    ['Facebook', 'u'],
    ['X', 'url'],
    ['Reddit', 'url'],
    ['LinkedIn', 'url'],
  ])('gives %s the full URL, with the filters', (label, parameter) => {
    expect(hrefOf(label).searchParams.get(parameter)).toBe(url)
  })

  it.each([
    ['Email', 'body'],
    ['Text message', 'body'],
    ['WhatsApp', 'text'],
  ])('puts the URL at the end of the %s message', (label, parameter) => {
    expect(hrefOf(label).searchParams.get(parameter)?.endsWith(` ${url}`)).toBe(true)
  })

  it('writes a space as %20, because mail apps show a plus sign', () => {
    expect(shareLinks(url).filter((link) => link.href.includes('+'))).toEqual([])
  })
})
