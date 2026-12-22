import {it,expect} from 'vitest'
import {evaluate,project} from '../src/gate.ts'
const head='1'.repeat(40)
const valid={project,branch:{name:'main',isMain:true,commit:{sha:head}},analysis:{key:'a1',revision:head},analysisId:'a1',status:'OK'}
it('binds an affirmative result to main and one analysis',()=>{
  expect(evaluate(valid,head)).toBe('pass')
  expect(evaluate({...valid,analysisId:'a2'},head)).toBe('stale')
  expect(evaluate(valid,'2'.repeat(40))).toBe('stale')
})
it('rejects wrong scope',()=>{
  expect(evaluate({...valid,project:'another'},head)).toBe('unverified')
  expect(evaluate({...valid,branch:{...valid.branch,name:'dev'}},head)).toBe('unverified')
})
it('keeps absent and failing decisions separate',()=>{
  expect(evaluate(null,head)).toBe('unverified')
  expect(evaluate({...valid,status:'NONE'},head)).toBe('pending')
  expect(evaluate({...valid,status:'ERROR'},head)).toBe('fail')
})
