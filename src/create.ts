import { AgentWorkflowRunner,OmegaRuntime,ProviderRegistry,ToolRegistry,defineWorkflow,tool,toolStep,inputStep,outputStep } from '@future-agi/omega-core'
import { join } from 'node:path'
import { generate } from './engineer.ts'
import { control } from './calendar.ts'
import { lease,log,runDir } from './store.ts'
const id=process.argv[2]||'create-'+Date.now()
const dir=runDir(id)
const release=lease(dir)
process.env.OMEGA_TOOL_JOURNAL_DIR=join(dir,'journal')
const tools=new ToolRegistry()
tools.register(tool({name:'coverage',description:'Run the adjacent-day control',inputSchema:{},execute:async()=>{
  const results=await control(2)
  if(!results.every(Boolean))throw Error('Control failed')
  log(dir,{id,caseId:'fixture-monday',agent:'Coverage analyst',event:'control',results,next:'engineer'})
  return {gap:'same weekday seven days later'}
}}))
tools.register(tool({name:'engineer',description:'Supervise an offline test author',inputSchema:{gap:'string'},execute:async({gap})=>{
  if(gap!=='same weekday seven days later')throw Error('Invalid request')
  const result=await generate(dir)
  log(dir,{id,agent:'Test engineer',caseId:'fixture-monday',event:'generated',session:result.session,digest:result.digest,next:'verify'})
  return {digest:result.digest}
}}))
const flow=defineWorkflow({id:'fixture',name:'Controlled generation',steps:[
  inputStep(),toolStep('assess','coverage',{arguments:{}}),
  toolStep('author','engineer',{arguments:{gap:'{{nodes.assess.content.gap}}'}}),
  outputStep('end',{inputFrom:'nodes.author.content'})
]}).workflow
try{
  const runner=new AgentWorkflowRunner({runtime:new OmegaRuntime({tools,providers:new ProviderRegistry()}),agents:[]})
  const r=await runner.run(flow,{input:{}})
  if(r.status!=='succeeded'){
    log(dir,{id,caseId:'fixture-monday',event:'blocked',agent:'Test engineer',decision:'Inspect the generation intent before retry'})
    throw Error(String(r.steps.at(-1)?.error))
  }
}finally{release()}
