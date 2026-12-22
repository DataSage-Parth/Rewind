import { fork } from 'node:child_process'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
import { existsSync,statSync } from 'node:fs'
import { plain,hash } from './lab.ts'
import { atomic,now,read,runDir } from './store.ts'

const id='drill-'+Date.now()
const root=runDir(id)
const shots=[]
async function worker(run:string,point?:string) {
  return new Promise<number>((accept,reject)=>{
    const child=fork('src/shift.ts',[run],{env:{...process.env,REWIND_DRILL:point||''},silent:true,timeout:120000})
    child.stdout?.resume()
    child.stderr?.pipe(process.stderr)
    let killed=false
    child.on('message',m=>{
      if(point && (m as {point:string}).point===point)killed=child.kill('SIGKILL')
    })
    child.on('error',reject)
    child.on('exit',(code,signal)=>{
      if(point?killed&&signal==='SIGKILL':code===0)accept(child.pid!)
      else reject(Error('Unexpected exit '+code+' '+signal))
    })
  })
}
await worker(id+'-clean')
const baseline=JSON.parse(plain(join(runDir(id+'-clean'),'receipt.json')))
const cp=join(root,'checkpoint.json')
for(const point of ['before-engineer','after-engineer','parent-1']){
  const start=Date.now()
  const pid=await worker(id,point)
  const state=read<{completedNodeIds:string[],nextNodeIds:string[]}>(cp)
  const killedAt=now()
  shots.push({point,pid,killedAt,launchMs:Date.now()-start,completed:state.completedNodeIds,next:state.nextNodeIds})
  console.log('Stopped',pid,point,state.completedNodeIds)
}
const trial=join(root,'parent-1.json')
assert(existsSync(trial))
const time=statSync(trial).mtimeMs
const saved=hash(plain(trial))
const start=Date.now()
await worker(id)
const recoveryMs=Date.now()-start
assert.equal(statSync(trial).mtimeMs,time)
assert.equal(hash(plain(trial)),saved)
const receipt=JSON.parse(plain(join(root,'receipt.json')))
assert.equal(receipt.patchHash,baseline.patchHash)
assert.equal(receipt.decision,baseline.decision)
assert.equal(receipt.decision,'verified fixture')
const finished=receipt.events.filter((e:{event:string})=>e.event==='completed')
assert.equal(finished.length,8)
assert.equal(new Set(finished.map((e:{task:string})=>e.task)).size,8)
assert.equal(receipt.events.filter((e:{event:string})=>e.event==='resume').length,3)
const result={id,kind:'controlled fault drill',baseline:baseline.id,shots,recoveryMs,savedTrial:saved,completed:finished.map((e:{task:string})=>e.task),patchHash:receipt.patchHash,decision:receipt.decision,ended:now()}
atomic(join(root,'drill.json'),JSON.stringify(result,null,2))
console.log('Recovered',id,recoveryMs+'ms','8 unique completions')
