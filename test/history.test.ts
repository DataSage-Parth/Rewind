import { expect, it } from 'vitest'
import { classify } from '../src/history.ts'

it('refuses unrelated changes', () => {
  expect(() => classify('fix: dates')).toThrow('Unexpected')
})
it('requires both sides of the calendar change', () => {
  const before = "-    const today_D = () => today[_ + 'Day']();"
  const after = "+    const today_d = () => today[_ + 'Date']();"
  expect(() => classify(after)).toThrow()
  expect(classify(before+'\n'+after)).toContain('week later')
})
