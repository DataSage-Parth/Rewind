import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

export const pins = {
  parent: '76482b3fa0ed93eaf93c128e0b7ab9c0363f437b',
  fixed: 'c5ab50f247f47bd660059871eca0ef3c128322a6',
  current: 'e6800aa902fcbd523d5ea06a9a79050878cfa48e'
}

export function classify(diff: string) {
  if (!diff.includes("-    const today_D = () => today[_ + 'Day']();") ||
      !diff.includes("+    const today_d = () => today[_ + 'Date']();")) {
    throw new Error('Unexpected getDayName change')
  }
  return 'A matching weekday in the same month could be labelled Today even a week later.'
}

export function inspect(folder: string) {
  const git = (...args: string[]) => execFileSync('git', ['--no-replace-objects', ...args], {
    cwd: folder, timeout: 8000, maxBuffer: 512000, encoding: 'utf8',
    env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
  }).trim()
  if (git('rev-list', '--parents', '-1', pins.fixed) !== pins.fixed + ' ' + pins.parent)
    throw new Error('Expected the single pinned parent')
  git('merge-base', '--is-ancestor', pins.fixed, pins.current)
  const diff = git('diff', '--no-ext-diff', '--no-textconv', pins.parent, pins.fixed, '--', 'src/dateformat.js')
  return { ...pins, rationale: classify(diff), diffHash: createHash('sha256').update(diff).digest('hex') }
}

export function coverage(folder: string) {
  const matches = execFileSync('git', ['--no-replace-objects','grep','-l','-F','DDD',pins.current,'--','test/'], {
    cwd: folder, timeout: 8000, maxBuffer: 20000, encoding: 'utf8'
  }).trim().split('\n').map(line => line.slice(41))
  return { matches, status: 'uncertain', next: 'Run the existing assertions against the parent before generation.' }
}
