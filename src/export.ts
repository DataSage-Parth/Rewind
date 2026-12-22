import { render } from './edition.ts'
const input=process.argv[2]
if(input&&!/^[a-z][a-z0-9-]{2,58}$/.test(input))throw Error('Invalid run')
render(input?'.rewind/'+input+'/receipt.json':'evidence/sunrise-01.json',input?undefined:'evidence/drill.json')
