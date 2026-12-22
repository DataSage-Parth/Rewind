import {existsSync,statfsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {verified} from './edition.ts'
import {plain,isolated} from './lab.ts'
const [major,minor]=process.versions.node.split('.').map(Number)
const disk=statfsSync('.')
const freeMiB=Math.floor(disk.bavail*disk.bsize/1048576)
const git=execFileSync('git',['--version'],{encoding:'utf8',timeout:5000}).trim()
const evidence=verified(JSON.parse(plain('evidence/sunrise-01.json')))
const ready=(major!>22||(major===22&&minor!>=18))&&freeMiB>=512&&await isolated('typeof process')==='undefined'
const bin=process.env.TIRION_BIN||'.rewind/tirion/tirion.exe'
const cpu=await fetch('http://127.0.0.1:9931/health',{signal:AbortSignal.timeout(2500),redirect:'error'}).then(r=>r.ok).catch(()=>false)
console.log(JSON.stringify({node:process.version,git,freeMiB,evidence:evidence.id,readyForReplay:ready,localProviderResponded:cpu,tirionPathPresent:existsSync(bin)},null,2))
if(!ready)process.exitCode=1
