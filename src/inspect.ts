import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, ProviderRegistry, inputStep, outputStep, tool, toolStep, defineWorkflow } from '@future-agi/omega-core'
import { mkdirSync, renameSync, writeFileSync, mkdtempSync } from 'node:fs'
import { coverage, inspect } from './history.ts'

const folder = process.argv[2]
if (!folder) throw new Error('Pass a clean node-dateformat checkout')
mkdirSync('.rewind', { recursive: true })
const dir = mkdtempSync('.rewind/inspect-')
process.env.OMEGA_TOOL_JOURNAL_DIR = dir + '/journal'
const tools = new ToolRegistry()
tools.register(tool({name:'historian',description:'Check lineage and isolate the calendar fix',inputSchema:{},execute:()=>inspect(folder)}))
tools.register(tool({name:'coverage',description:'Locate relative date assertions',inputSchema:{revision:'string'},execute:({revision})=>{
  if (typeof revision !== 'string') throw new Error('Missing historical revision')
  return {revision,...coverage(folder)}
}}))
const graph = defineWorkflow({id:'dateformat',name:'Historical inspection',steps:[
  inputStep(), toolStep('history','historian',{arguments:{}}),
  toolStep('tests','coverage',{arguments:{revision:'{{nodes.history.content.current}}'}}),
  outputStep('result',{inputFrom:'nodes.tests.content'})
]}).workflow
const runner = new AgentWorkflowRunner({
  runtime:new OmegaRuntime({tools,providers:new ProviderRegistry()}),agents:[],
  onEvent(event) {
    if (event.kind !== 'workflow.checkpointed') return
    writeFileSync(dir+'/partial',JSON.stringify(event.checkpoint),{flush:true})
    renameSync(dir+'/partial',dir+'/checkpoint.json')
  }
})
const result = await runner.run(graph,{input:{}})
console.log(JSON.stringify({dir,status:result.status,output:result.output},null,2))
if (result.status !== 'succeeded') process.exitCode = 1
