import { z } from 'zod'
import { hash,plain,revisions } from './lab.ts'
import { verdict,specimen } from './calendar.ts'
import { atomic,directory } from './store.ts'

const sha=z.string().regex(/^[a-f0-9]{64}$/)
const timestamp=z.iso.datetime()
const sample=z.object({trial:z.number().int(),outcome:z.string(),observed:z.string(),digest:sha,ms:z.number().nonnegative()})
const receipt=z.object({
  id:z.string().regex(/^[a-z][a-z0-9-]+$/),kind:z.literal('controlled fixture'),started:timestamp,ended:timestamp,
  decision:z.string(),patch:z.string(),patchHash:sha,
  generation:z.object({digest:sha,test:z.string(),session:z.string()}).passthrough(),
  coverage:z.object({decision:z.string(),adjacent:z.array(z.boolean()).length(3)}),
  quality:z.object({gate:z.string(),scope:z.string()}).passthrough(),
  rows:z.array(z.object({rev:z.enum(revisions),source:z.string(),sourceHash:sha,samples:z.array(sample).length(3)})).length(3),
  events:z.array(z.object({utc:timestamp,event:z.string()}).passthrough()),
  notes:z.array(z.string())
}).passthrough()

export function verified(input:unknown){
  const d=receipt.parse(input)
  const patchLines=d.generation.test.trimEnd().split('\n')
  const expectedPatch=['--- /dev/null','+++ b/test/test_next_monday.js','@@ -0,0 +1,'+patchLines.length+' @@',...patchLines.map(l=>'+'+l),''].join('\n')
  const steps=d.events.filter(e=>e.event==='completed')
  if(d.generation.digest!=='5fea8befab670f8fa668dcc53d0bda31bccb8332c99706b25201b5491e8d1508'||
     d.patch!==expectedPatch||d.events.some(e=>e.id!==d.id||e.caseId!=='fixture-monday')||
     steps.map(e=>e.step).join()!=='historian,coverage,engineer,parent,fixed,current,quality,reporter'||
     d.generation.digest!==hash(d.generation.test)||hash(d.patch)!==d.patchHash||
     d.rows.some((r,i)=>r.rev!==revisions[i]||r.source!==specimen(r.rev)||hash(r.source)!==r.sourceHash||
      r.samples.some((s,j)=>s.digest!==d.generation.digest||s.trial!==j+1))||
     verdict(d.rows)!==d.decision||Date.parse(d.ended)<Date.parse(d.started)||
     !d.coverage.adjacent.every(Boolean)||d.quality.gate!=='unavailable')throw Error('Inconsistent fixture receipt')
  return d
}
export function embed(value:unknown){
  return JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
}
export function render(source:string,drill?:string) {
  const d=verified(JSON.parse(plain(source)))
  const drillData=drill?JSON.parse(plain(drill)):null
  if(drillData && (drillData.kind!=='controlled fault drill'||drillData.patchHash!==d.patchHash||
    drillData.decision!==d.decision||drillData.completed.length!==8||new Set(drillData.completed).size!==8||drillData.shots.length!==3)) throw Error('Unrelated recovery result')
  const data={run:d,drill:drillData}
  const html=plain('web/index.html').replace('/*sheet*/',()=>plain('web/style.css'))
    .replace('/*payload*/',()=>embed(data)).replace('/*actions*/',()=>plain('web/ui.js'))
  directory('edition')
  atomic('edition/index.html',html)
  atomic('edition/receipt.json',JSON.stringify(data,null,2))
  atomic('edition/monday.patch',d.patch)
  const md=['# The Morning Edition','',d.id+' · controlled fixture · '+d.decision,'',d.started+' to '+d.ended,
    '',...d.rows.map(r=>'- '+r.rev+' — '+r.samples.map(s=>s.observed).join(', ')),'',
    'Test SHA-256 '+d.generation.digest,'','Quality unavailable. No patch merged.','',
    d.coverage.decision,'',drillData?'Separate drill '+drillData.id+' recovered in '+drillData.recoveryMs+' ms.':'No drill supplied.',
    '','Run npm run reproduce -- --case monday for fresh execution.']
  atomic('edition/briefing.md',md.join('\n')+'\n')
  console.log('Exported',d.id,'edition/index.html')
}
