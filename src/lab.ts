import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdtempSync, readFileSync, rmdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { getQuickJS, shouldInterruptAfterDeadline } from 'quickjs-emscripten'
import { pins } from './history.ts'

export const hash = (text: string) => createHash('sha256').update(text).digest('hex')
export const repo = resolve('.rewind/dateformat')
export const revisions = ['parent','fixed','current'] as const
export type Revision = typeof revisions[number]
export const cases = {
  monday: { ...pins, suite: 'test_threedays.js', count: 12 },
  epoch: { parent:'466088f03366c0ed78b6d2532f78953a59ebbc9a', fixed:'3a238d9c55dbaa9ddc693fd215598fc847b7e899', current:pins.current, suite:'test_isoutcdatetime.js', count:1 },
  rounding: { parent:'04950a4ffe4c3e2afc9008ad02ad60707311bc67', fixed:'488a0d6b359d6310287b67eddd9939528c3e83f2', current:pins.current, suite:'test_mask-l_.js', count:5 }
}
export type Case = keyof typeof cases

export function git(folder:string, ...args:string[]) {
  return execFileSync('git',['--no-replace-objects','-c','core.hooksPath=/dev/null','-c','core.autocrlf=false',...args],{
    cwd:folder, timeout:30000, maxBuffer:512000, encoding:'utf8',
    env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}
  }).replaceAll('\r\n','\n')
}

export function plain(file:string) {
  const stat=lstatSync(file)
  if(!stat.isFile() || stat.size>262144) throw Error('Refused file')
  return readFileSync(file,'utf8')
}

function snapshot(sha:string) {
  const base=mkdtempSync(resolve('.rewind/tree-'))
  const tree=join(base,'checkout')
  git(repo,'worktree','add','--quiet','--detach',tree,sha)
  try {
    if(git(tree,'rev-parse','HEAD').trim()!==sha || lstatSync(join(tree,'src')).isSymbolicLink()) throw Error('Unsafe tree')
    const source=plain(join(tree,'src/dateformat.js')).replaceAll('\r\n','\n')
    if(source!==git(repo,'show',sha+':src/dateformat.js')) throw Error('Changed source')
    return source
  } finally {
    git(repo,'worktree','remove',tree)
    rmdirSync(base)
  }
}

// No host objects or callbacks cross the interpreter boundary.
export async function isolated(code:string) {
  const engine=await getQuickJS()
  return engine.evalCode(code,{memoryLimitBytes:16*1024*1024,shouldInterrupt:shouldInterruptAfterDeadline(Date.now()+1500)})
}

function moduleCode(source:string) {
  return ';'+source.replace(/^export (?:default )?/gm,'')+'\n'
}

const frozen = `
const RealClock=Date
globalThis.Date=class extends RealClock {
  constructor(...args){ super(...(args.length?args:['2024-06-10T12:00:00Z'])) }
  static now(){return new RealClock('2024-06-10T12:00:00Z').getTime()}
}
`
const harness = `
let setup=()=>{}, results=[]
function beforeEach(fn){setup=fn}
function describe(name,fn){fn()}
function it(name,fn){
  setup()
  let done=false
  try {fn(()=>{done=true}); if(fn.length&&!done) throw Error('Incomplete'); results.push('pass')}
  catch(e){ if(e.name!=='Mismatch')throw e; results.push(e.message) }
}
function compare(a,b,eq){
  if((a===b)!==eq)throw Object.assign(new Error(JSON.stringify([a,b])),{name:'Mismatch'})
}
function strictEqual(a,b){compare(a,b,true)}
function notStrictEqual(a,b){compare(a,b,false)}
`
export async function existing(id:Case) {
  const item=cases[id]
  if(git(repo,'rev-list','--parents','-1',item.fixed).trim()!==item.fixed+' '+item.parent) throw Error('Unexpected lineage')
  git(repo,'merge-base','--is-ancestor',item.fixed,item.current)
  const file='test/'+item.suite
  const suite=git(repo,'show',pins.current+':'+file)
  const body=suite.replace(/^import .*$/gm,'')
  const checks=[]
  for(const rev of revisions) {
    const source=snapshot(item[rev])
    const raw=await isolated(frozen+moduleCode(source)+harness+body+'\nJSON.stringify(results)')
    const outcomes:string[]=JSON.parse(String(raw))
    if(outcomes.length!==item.count) throw Error('Incomplete suite')
    checks.push({rev,sha:item[rev],sourceHash:hash(source),outcomes})
  }
  const signature={monday:'',epoch:'["2024-06-10T12:00:00Z","1970-01-01T00:00:00Z"]',rounding:'["44","43"]'}[id]
  const clean=checks.every(c=>c.outcomes.every(x=>x==='pass'))
  const covered=checks[0]!.outcomes.includes(signature) && checks.slice(1).every(c=>c.outcomes.every(x=>x==='pass'))
  return {id,file,suiteHash:hash(suite),checks,decision:covered?'already covered':clean?'gap candidate':'inconclusive'}
}

export function checkTest(test:string) {
  if(test.length>1600 || !test.includes('strictEqual(') || !test.includes('Monday') ||
    /\b(?:process|require|eval|fetch|git|skip|only|Function|constructor|while|catch)\b/.test(test.replace('constructor(...args)',''))) throw Error('Rejected test shape')
}

export async function prove(rev:Revision,test:string,digest:string) {
  checkTest(test)
  const source=snapshot(pins[rev])
  const samples=[]
  for(let trial=1;trial<=3;trial++){
    if(hash(test)!==digest) throw Error('Test digest mismatch')
    const start=performance.now()
    const code=moduleCode(source)+harness+test.replace(/^import .*$/gm,'')+'\nJSON.stringify(results)'
    const outcome=JSON.parse(String(await isolated(code)))
    if(outcome.length!==1) throw Error('Expected exactly one assertion case')
    const observed=await isolated(frozen+moduleCode(source)+'dateFormat(new Date("2024-06-17T12:00:00Z"),"UTC:DDDD")')
    if(typeof observed!=='string' || !['Today','Monday'].includes(observed)) throw Error('Unexpected behavior')
    samples.push({trial,observed,outcome:outcome[0],ms:Math.round(performance.now()-start),digest})
  }
  return {rev,sha:pins[rev],sourceHash:hash(source),samples}
}

export function decide(rows:Awaited<ReturnType<typeof prove>>[]) {
  if(rows.length!==3 || rows.some((r,i)=>r.rev!==revisions[i] || r.sha!==pins[r.rev] || r.samples.length!==3))return 'inconclusive'
  if(new Set(rows.flatMap(r=>r.samples.map(s=>s.digest))).size!==1)return 'inconclusive'
  if(rows.some(r=>new Set(r.samples.map(s=>JSON.stringify([s.observed,s.outcome]))).size!==1))return 'flaky'
  const [a,b,c]=rows.map(r=>r.samples[0]!)
  if(a?.outcome==='pass') return 'no protection'
  if(a?.observed!=='Today'||a.outcome!=='["Today","Monday"]'||b?.observed!=='Monday'||b.outcome!=='pass')return 'inconclusive'
  return c?.outcome==='pass'&&c.observed==='Monday'?'historically verified':'possible recurrence'
}
