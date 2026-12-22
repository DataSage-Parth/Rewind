import { AgentWorkflowRunner,OmegaRuntime,ProviderRegistry,ChatCompletionsCompatibleProvider,ToolRegistry,agentStep,defineWorkflow,tool,toolStep,inputStep,outputStep,type AgentWorkflowCheckpoint } from '@future-agi/omega-core'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { control,sample,specimen,verdict,type Sample } from './calendar.ts'
import { hash,plain,revisions,git } from './lab.ts'
import type {Generation} from './engineer.ts'
import { atomic,capacity,lease,log,now,read,runDir,save } from './store.ts'

const args=process.argv.slice(2)
if(args[0]==='--case' && args[1]!=='monday')throw Error('Use --case monday')
const id=args[0]&&!args[0].startsWith('--')?args[0]:'shift-'+Date.now()
const dir=runDir(id)
const file=(f:string)=>join(dir,f)
const live=args.includes('--agents')
const generation=read<Generation>('evidence/generation.json')
const {test,digest}=generation
if(hash(test)!==digest||digest!=='5fea8befab670f8fa668dcc53d0bda31bccb8332c99706b25201b5491e8d1508')throw Error('Test hash mismatch')
const key=hash(JSON.stringify([generation,process.version,live,...['src/calendar.ts','src/shift.ts','src/store.ts','src/lab.ts','package-lock.json'].map(p=>plain(p).replaceAll('\r\n','\n'))]))
const cp=file('checkpoint.json')
const release=lease(dir)
process.env.OMEGA_TOOL_JOURNAL_DIR=file('journal')
const metaFile=file('meta.json')
const event=(e:Record<string,unknown>)=>log(dir,{id,caseId:'fixture-monday',...e})
const stages=['historian','coverage','engineer',...revisions,'quality','reporter']
const tasks=stages.map(stage=>hash(key+stage))
const data=<T>(name:string)=>read<T>(file(name+'.done'))
const rows=()=>revisions.map(rev=>({rev,source:specimen(rev),sourceHash:hash(specimen(rev)),samples:data<Sample[]>(rev)}))
async function barrier(point:string){
  if(process.send && process.env.REWIND_DRILL===point){
    process.send({point})
    await new Promise((_,reject)=>setTimeout(()=>reject(Error('Drill parent absent')),8000))
  }
}
async function work(name:string) {
  switch(name){
    case 'historian':return {versions:revisions.map(rev=>hash(specimen(rev))),decision:'Same weekday, different date'}
    case 'coverage':{
      const adjacent=await control(2)
      if(!adjacent.every(Boolean))throw Error('Baseline failure')
      return {adjacent,decision:'Reject the two-day check. It passes on the buggy version.'}
    }
    case 'engineer':return {digest,session:generation.session,decision:'Reuse the recorded Tirion test'}
    case 'quality':return {scope:'fixture only',gate:'unavailable',decision:verdict(rows())}
    case 'reporter':return {decision:verdict(rows()),merged:false}
    default:{
      const rev=revisions.find(r=>r===name)
      if(!rev)throw Error('Unknown step')
      const samples=[]
      for(let i=1;i<=3;i++){
        const at=file(rev+'-'+i+'.json')
        if(!existsSync(at)){
          save(at,await sample(rev,test,digest,i))
          await barrier(rev+'-'+i)
        }
        const s=read<Sample>(at)
        if(s.trial!==i||s.digest!==digest)throw Error('Stale trial')
        samples.push(s)
      }
      return samples
    }
  }
}

async function main(){
  capacity(dir)
  if(!existsSync(metaFile))save(metaFile,{id,key,started:now(),node:process.version,omega:'1.4.2',revision:git('.','rev-parse','HEAD').trim(),live})
  const meta=read<{id:string,key:string,started:string}>(metaFile)
  if(meta.id!==id)throw Error('Unexpected run ID')
  if(existsSync(file('receipt.json'))){
    const receipt=plain(file('receipt.json'))
    if(hash(receipt)!==plain(file('receipt.sha256')))throw Error('Corrupt receipt')
    if(JSON.parse(receipt).id!==id)throw Error('Receipt belongs to another run')
    console.log('Already complete',id)
    return
  }
  if(meta.key!==key)throw Error('Input change. Choose a new run ID.')
  const tools=new ToolRegistry()
  const nodes=stages.map((name,index)=>{
    const previous=stages[index-1]
    const agent=index>=3&&index<=5?'verifier':name
    tools.register(tool({name,description:'Controlled calendar '+name,annotations:{idempotent:true},inputSchema:{},execute:async()=>{
      if(previous)data(previous)
      const stamp={step:name,agent,task:tasks[index],attempt:randomUUID(),input:previous||key,next:stages[index+1]||'human'}
      const to=file(name+'.done')
      if(existsSync(to)){
        data(name)
        event({...stamp,event:'reconciled'})
      }else{
        event({...stamp,event:'started'})
        await barrier('before-'+name)
        const result=await work(name)
        save(to,result)
        event({...stamp,event:'completed',digest:hash(JSON.stringify(result)),decision:'decision' in result?result.decision:result.map(s=>s.outcome).join(', ')})
        await barrier('after-'+name)
      }
      return {task:tasks[index]!,decision:name==='reporter'?verdict(rows()):name}
    }}))
    return toolStep(name,name,{arguments:{}})
  })
  const providers=new ProviderRegistry()
  const agents=[
    {id:'analyst',name:'Coverage analyst',model:'cpu',instructions:'Identify the blind spot in one concise sentence. No tools.',tools:[]},
    {id:'editor',name:'Morning editor',model:'cpu',instructions:'Give a concise reviewer action using the supplied evidence. State that this is a controlled fixture.',tools:[]}
  ]
  if(live)providers.register(new ChatCompletionsCompatibleProvider({id:'cpu',baseUrl:'http://127.0.0.1:9931/v1',model:'qwen3',totalTimeoutMs:120000}))
  const modelSteps=live?[
    agentStep('analysis',agents[0]!,{input:'Controlled fixture. The clock is Monday June 10. The appointment is Monday June 17. The {{nodes.reporter.content.decision}} returns Today on the parent and Monday on fixed and current. Explain why comparing weekdays alone is insufficient. Do not invent dates.'}),
    agentStep('editorial',agents[1]!,{input:'Analyst: {{nodes.analysis.content}}. No patch merged. What should Parth review?'})
  ]:[]
  const graph=defineWorkflow({id:'calendar',name:'Controlled calendar',steps:[inputStep(),...nodes,...modelSteps,outputStep('out',{inputFrom:live?'nodes.editorial.content':'nodes.reporter.content'})]}).workflow
  const runner=new AgentWorkflowRunner({runtime:new OmegaRuntime({tools,providers}),agents:live?agents:[],onEvent(e){
    if(e.kind==='workflow.checkpointed'&&e.checkpoint&&e.checkpoint.phase!=='failed'){
      save(cp,e.checkpoint)
      const latest=e.checkpoint.completedNodeIds.at(-1)
      if(live&&e.checkpoint.phase==='after_superstep'&&(latest==='analysis'||latest==='editorial')){
        event({event:'model response',step:latest,agent:latest==='analysis'?'Coverage analyst':'Morning editor',next:e.checkpoint.nextNodeIds[0]||'human'})
      }
    }
  }})
  const prior=existsSync(cp)?read<AgentWorkflowCheckpoint>(cp):undefined
  for(const stage of stages){
    if(prior?.completedNodeIds.includes(stage))data(stage)
  }
  if(prior)event({event:'resume',completed:prior.completedNodeIds,next:prior.nextNodeIds})
  if(prior?.phase!=='finished'){
    const r=prior?await runner.resume(graph,{input:{}},{checkpoint:prior}):await runner.run(graph,{input:{}})
    if(r.status!=='succeeded')throw Error('Workflow stopped at '+r.steps.at(-1)?.nodeId)
  }
  const final=read<AgentWorkflowCheckpoint>(cp)
  if(final.phase!=='finished')throw Error('Missing final checkpoint')
  const events=plain(file('events.jsonl')).trim().split('\n').map(l=>JSON.parse(l))
  const matrix=rows()
  const patch=['--- /dev/null','+++ b/test/test_next_monday.js','@@ -0,0 +1,'+test.trimEnd().split('\n').length+' @@',...test.trimEnd().split('\n').map(l=>'+'+l),''].join('\n')
  const receipt={...meta,ended:now(),kind:'controlled fixture',generation,patch,patchHash:hash(patch),rows:matrix,decision:verdict(matrix),coverage:data('coverage'),quality:data('quality'),events,completed:final.completedNodeIds,
    notes:live?['analysis','editorial'].map(n=>(final.state.nodes as Record<string,{content:string}>)[n]!.content):[]}
  const body=JSON.stringify(receipt,null,2)
  atomic(file('receipt.sha256'),hash(body))
  atomic(file('receipt.json'),body)
  console.log('Receipt',file('receipt.json'),receipt.decision)
}
try{await main()}catch(e){event({event:'blocked',reason:'Check provider, inputs and checkpoint'});throw e}finally{release()}
