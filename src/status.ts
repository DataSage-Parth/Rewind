import { existsSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { plain } from './lab.ts'
import { read } from './store.ts'
const id=process.argv[2]
if(!id||!/^[a-z][a-z0-9-]{2,58}$/.test(id))throw Error('Pass a valid run ID')
const dir=resolve('.rewind',id)
const file=(name:string)=>join(dir,name)
if(!existsSync(dir))throw Error('Unknown run')
const checkpoint=existsSync(file('checkpoint.json'))?read<{completedNodeIds:string[],nextNodeIds:string[]}>(file('checkpoint.json')):undefined
const latest=existsSync(file('events.jsonl'))?JSON.parse(plain(file('events.jsonl')).trim().split('\n').at(-1)!):null
let active=false
if(existsSync(file('worker.lock'))){
  const pid=Number(plain(file('worker.lock')))
  if(Number.isSafeInteger(pid)&&pid>0){
    try{process.kill(pid,0);active=true}catch{active=false}
  }
}
console.log(JSON.stringify({id,active,receipt:existsSync(file('receipt.json')),completed:checkpoint?.completedNodeIds,next:checkpoint?.nextNodeIds,latest},null,2))
