import { CommandSubagentRunner, LocalSandbox, createShellSubagentProfile, InMemoryTraceSink } from '@future-agi/omega-core'
import { existsSync, readdirSync,writeFileSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { z } from 'zod'
import { checkTest,hash,plain,git } from './lab.ts'
import { directory,now,save,read } from './store.ts'

const task='This is the REWIND controlled calendar fixture, not an external repository. Create only test_next_monday.js via apply_patch. Write a single Mocha it test in ESM importing strictEqual from node:assert and dateFormat from ../lib/dateformat.js. Freeze Date using a subclass with constructor(...args), restore in finally. Clock 2024-06-10T12:00:00Z. Format 2024-06-17T12:00:00Z with UTC:DDDD. Expect Monday. No shell or other tools. Tell me when written.'
export const filename='test_next_monday.js'
export type Generation={test:string,digest:string,session:string,started:string,ended:string,worker:string,events:string[],taskHash:string,provider:string}

export async function generate(dir:string):Promise<Generation> {
  const receipt=join(dir,'generation.json')
  if(existsSync(receipt))return read<Generation>(receipt)
  const marker=join(dir,'generation.intent')
  if(existsSync(marker))throw Error('Review interrupted request before retry')
  const bin=resolve(process.env.TIRION_BIN||'.rewind/tirion/tirion.exe')
  const workspace=directory(join(dir,'proposal'))
  if(readdirSync(workspace).length)throw Error('Workspace must be empty')
  git(workspace,'init','--quiet','--template=')
  const interactive=process.env.REWIND_INTERACTIVE==='1'
  const settings=resolve(interactive?'.rewind/build.toml':'config/local.toml')
  const env={TIRION_OFFLINE:'1', TIRION_HOME:join(dir,'tirion'), TIRION_SETTINGS_PATH:settings}
  const profile=createShellSubagentProfile({id:'tirion',name:'Test engineer',command:bin,
    args:['--cd',workspace,'--prompt',task,'--timeout','1200','--format','result-json','--prompt-permission-mode','fail-on-ask'],env,timeoutMs:1230000})
  const trace=new InMemoryTraceSink()
  const started=now()
  writeFileSync(marker,hash(task),{flag:'wx',flush:true})
  const r=await new CommandSubagentRunner().run({task,stdin:'',profile,trace,parent:{agentId:'engineer'},
    sandbox:new LocalSandbox({mode:'local',root:workspace,inheritEnv:false})})
  if(r.status!=='succeeded'||r.exitCode!==0)throw Error('Tirion '+r.status+' (exit '+r.exitCode+')')
  const session=z.object({session_id:z.string().regex(/^sess_[a-z0-9]+$/),outcome:z.object({status:z.literal('completed')})}).parse(JSON.parse(r.stdout)).session_id
  if(readdirSync(workspace).filter(f=>f!=='.git').join()!==filename)throw Error('Unexpected change')
  const test=plain(join(workspace,filename)).replaceAll('\r\n','\n')
  checkTest(test)
  const record={test,digest:hash(test),session,started,ended:now(),worker:r.id,
    events:trace.events.map(e=>e.kind),taskHash:hash(task),provider:interactive?'interactive Codex':'local'}
  save(receipt,record)
  return record
}
