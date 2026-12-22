import { hash,isolated,type Revision } from './lab.ts'

// Deliberately controlled specimens. These are never third-party revisions.
const weekday = "(d) => ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getUTCDay()]"
export const versions={
  parent: "function dateFormat(d){const now=new Date(); return d.getUTCDay()===now.getUTCDay()?'Today':weekday(d)}",
  fixed: "function dateFormat(d){const now=new Date(); return d.toISOString().slice(0,10)===now.toISOString().slice(0,10)?'Today':weekday(d)}",
  current: "function dateFormat(d){return d.toDateString()===new Date().toDateString()?'Today':weekday(d)}"
}
export const specimen=(rev:Revision)=>'const weekday='+weekday+';\n'+versions[rev]+'\n'
export async function control(offset:number){
  const results=[]
  for(const rev of ['parent','fixed','current'] as const){
    const code=specimen(rev)+'const d=new Date();d.setUTCDate(d.getUTCDate()+'+offset+');dateFormat(d)===weekday(d)'
    results.push(await isolated(code))
  }
  return results
}
export async function sample(rev:Revision,test:string,digest:string,trial:number){
  if(hash(test)!==digest)throw Error('Hash mismatch')
  const started=performance.now()
  const source=specimen(rev)
  const program=source+`
  const observations=[]
  const original=dateFormat
  dateFormat=(d,mask)=>{
    const actual=original(d,mask)
    observations.push([new Date().toISOString(),d.toISOString(),mask,actual])
    return actual
  }
  const assertions=[]
  function it(name,fn){fn()}
  function strictEqual(actual,expected){assertions.push([actual,expected])}
  `+test.replace(/^import .*$/gm,'')+'\nJSON.stringify({observations,assertions})'
  const raw=JSON.parse(String(await isolated(program)))
  const observed=raw.observations[0]?.[3]
  if(!['Today','Monday'].includes(observed) || JSON.stringify(raw)!==JSON.stringify({
    observations:[['2024-06-10T12:00:00.000Z','2024-06-17T12:00:00.000Z','UTC:DDDD',observed]],
    assertions:[[observed,'Monday']]
  }))throw Error('Wrong assertion or observation')
  return {trial,observed,outcome:observed==='Monday'?'pass':JSON.stringify([observed,'Monday']),ms:Math.round(performance.now()-started),digest}
}
export type Sample=Awaited<ReturnType<typeof sample>>
export function verdict(rows:{rev:Revision,samples:Sample[]}[]) {
  if(rows.map(r=>r.rev).join()!=='parent,fixed,current'||rows.some(r=>r.samples.length!==3))return 'inconclusive'
  if(new Set(rows.flatMap(r=>r.samples.map(s=>s.digest))).size!==1)return 'inconclusive'
  if(rows.some(r=>new Set(r.samples.map(s=>s.outcome+s.observed)).size!==1))return 'quarantined'
  const [a,b,c]=rows.map(r=>r.samples[0]!)
  if(a?.outcome==='pass')return 'rejected'
  if(a?.observed!=='Today'||a.outcome!=='["Today","Monday"]'||b?.outcome!=='pass'||b.observed!=='Monday')return 'inconclusive'
  return c?.outcome==='pass'&&c.observed==='Monday'?'verified fixture':'possible recurrence'
}
