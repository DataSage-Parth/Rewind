import { AgentWorkflowRunner,OmegaRuntime,ProviderRegistry,ToolRegistry,defineWorkflow,tool,toolStep,inputStep,outputStep,type AgentWorkflowCheckpoint } from '@future-agi/omega-core'
import { existsSync,readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { inspect,coverage } from './history.ts'
import { cases,checkTest,decide,existing,git,hash,plain,prove,repo,revisions } from './lab.ts'
import { generate,type Generation,filename } from './engineer.ts'
import { atomic,capacity,lease,log,now,read,runDir,save } from './store.ts'

const id=process.argv[2]||'pilot-'+Date.now()
const dir=runDir(id)
const release=lease(dir)
const path=(name:string)=>join(dir,name)
const state=path('checkpoint.json')
const fresh=process.argv.includes('--replay')
const sourceKey=hash(JSON.stringify(cases)+['lab','proof','history','engineer','store'].map(f=>readFileSync('src/'+f+'.ts','utf8').replaceAll('\r\n','\n')).join('')+process.version+fresh)
const generation=()=>read<Generation>(path('generation.json'))
const get=<T>(stage:string)=>read<T>(path(stage+'.done'))
const evidence=()=>revisions.map(rev=>get<Awaited<ReturnType<typeof prove>>>(rev))
const roles=['Historian','Coverage analyst','Test engineer','Historical verifier','Quality engineer','Morning reporter']
const steps=[
  {name:'history',role:0,run:()=>({...inspect(repo),...coverage(repo)})},
  {name:'protection',role:1,run:async()=> {
    const checks=[]
    for(const key of ['monday','epoch','rounding'] as const)checks.push(await existing(key))
    if(checks[0]?.decision!=='gap candidate')throw Error('No supported gap')
    return {checks,decision:'request scoped test'}
  }},
  {name:'engineer',role:2,run:async()=>{
    if(fresh) {
      const test=plain('evidence/'+filename).replaceAll('\r\n','\n')
      checkTest(test)
      if(hash(test)!==plain('evidence/test.sha256').trim())throw Error('Test digest mismatch')
      save(path('generation.json'),{test,digest:hash(test),provider:'recorded test replay'})
    } else await generate(dir)
    const {test,digest,...info}=generation()
    if(hash(test)!==digest)throw Error('Modified generation')
    const target='test/'+filename
    const lines=test.trimEnd().split('\n')
    const patch=['diff --git a/'+target+' b/'+target,'new file mode 100644','--- /dev/null','+++ b/'+target,'@@ -0,0 +1,'+lines.length+' @@',...lines.map(l=>'+'+l),''].join('\n')
    atomic(path('proposal.patch'),patch)
    return {...info,digest,patchHash:hash(patch),decision:'verify identical assertion'}
  }},
  ...revisions.map(rev=>({name:rev,role:3,run:()=>prove(rev,generation().test,generation().digest)})),
  {name:'quality',role:4,run:()=>({proof:decide(evidence()),decision:'pending',reason:'The REWIND project does not cover an external patch.'})},
  {name:'report',role:5,run:()=>({decision:decide(evidence()),quality:'pending',merged:false})}
]

type Meta={id:string,started:string,key:string,revision:string}
async function main(){
  capacity(dir)
  const metaFile=path('meta.json')
  if(!existsSync(metaFile))save(metaFile,{id,started:now(),key:sourceKey,revision:git('.','rev-parse','HEAD').trim()})
  const meta=read<Meta>(metaFile)
  if(meta.key!==sourceKey||meta.id!==id)throw Error('Changed inputs. Start a new run.')
  if(existsSync(path('receipt.json'))){console.log('Complete',id);return}
  process.env.OMEGA_TOOL_JOURNAL_DIR=path('journal')
  const tools=new ToolRegistry()
  const graphSteps=steps.map((s,i)=>{
    const name=s.name
    const prev=steps[i-1]?.name
    const agent=roles[s.role]!
    tools.register(tool({name,description:agent,inputSchema:{},execute:async()=>{
      if(prev)get(prev)
      const task=hash(sourceKey+name+(i>2?generation().digest:''))
      const stamp={id,caseId:'monday',step:name,agent,task,attempt:randomUUID(),input:prev||'pins',next:steps[i+1]?.name||'human'}
      const file=path(name+'.done')
      if(existsSync(file)){get(name);log(dir,{...stamp,event:'reconciled'});return {task}}
      log(dir,{...stamp,event:'started'})
      const value=await s.run()
      save(file,value)
      const digest=hash(JSON.stringify(value))
      log(dir,{...stamp,event:'completed',digest,decision:'decision' in value?value.decision:'continue'})
      return {task}
    }}))
    return toolStep(name,name,{arguments:{}})
  })
  const graph=defineWorkflow({id:'rewind',name:'Historical proof',steps:[inputStep(),...graphSteps,outputStep('end',{inputFrom:'nodes.report.content'})]}).workflow
  const runner=new AgentWorkflowRunner({runtime:new OmegaRuntime({tools,providers:new ProviderRegistry()}),agents:[],onEvent(event){
    if(event.kind==='workflow.checkpointed' && event.checkpoint && event.checkpoint.phase!=='failed')save(state,event.checkpoint)
  }})
  const checkpoint=existsSync(state)?read<AgentWorkflowCheckpoint>(state):undefined
  if(checkpoint)log(dir,{id,event:'resume',completed:checkpoint.completedNodeIds,next:checkpoint.nextNodeIds})
  if(checkpoint?.phase!=='finished'){
    const result=checkpoint?await runner.resume(graph,{input:{}},{checkpoint}):await runner.run(graph,{input:{}})
    if(result.status!=='succeeded')throw Error('Stopped at '+result.steps.at(-1)?.nodeId+' — '+JSON.stringify(result.steps.at(-1)?.error)?.slice(0,190))
  }
  const stepsData=Object.fromEntries(steps.map(s=>[s.name,get(s.name)]))
  const patch=plain(path('proposal.patch'))
  if(hash(patch)!==get<{patchHash:string}>('engineer').patchHash)throw Error('Changed patch')
  const events=plain(path('events.jsonl')).trim().split('\n').map(l=>JSON.parse(l))
  const receipt={...meta,ended:now(),node:process.version,git:git('.','--version').trim(),omega:'1.4.2',steps:stepsData,rows:evidence(),generation:generation(),events,patch}
  atomic(path('receipt.json'),JSON.stringify(receipt,null,2))
  console.log('Receipt',id,decide(receipt.rows))
}
try { await main() } finally {release()}
