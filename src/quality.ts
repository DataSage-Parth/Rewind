import {checkMain} from './gate.ts'
try{
  const status=await checkMain()
  console.log(JSON.stringify(status,null,2))
  if(status.decision!=='pass')process.exitCode=2
}catch(e){
  console.error('Main gate unverified.',e instanceof Error?e.message:'Provider unavailable')
  process.exitCode=1
}
