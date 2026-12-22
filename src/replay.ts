import { execFileSync } from 'node:child_process'
if(process.argv.slice(2).join(' ')!=='--case monday')throw Error('Use --case monday')
execFileSync(process.execPath,['src/proof.ts','replay-'+Date.now(),'--replay'],{stdio:'inherit',timeout:180000})
