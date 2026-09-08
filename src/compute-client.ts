import type {ComputeJob,ComputeMessage,ComputeResult} from './compute-job';
type Handlers={progress?:(percent:number)=>void;result:(result:ComputeResult)=>void;error:(message:string)=>void};
/** Each job owns its worker: termination cancels CPU work and prevents stale delivery. */
export function startCompute(job:ComputeJob,handlers:Handlers){
 let worker:Worker|undefined,active=true,timer:ReturnType<typeof setTimeout>|undefined;
 const stop=()=>{active=false;clearTimeout(timer);worker?.terminate();};
 const fail=(message:string)=>{if(!active)return;stop();handlers.error(message);};
 try{
  worker=new Worker(new URL('./compute.worker.ts',import.meta.url),{type:'module'});
  worker.onmessage=(event:MessageEvent<ComputeMessage>)=>{
   if(!active)return;
   const data=event.data;
   if(data.type==='progress')handlers.progress?.(data.percent);
   else if(data.type==='error')fail(data.message);
   else if(data.type==='result'){stop();handlers.result(data.result);}
  };
  worker.onerror=()=>fail('The background calculation could not start or stopped unexpectedly. Reload and try again.');
  worker.onmessageerror=()=>fail('The background calculation returned unreadable data.');
  timer=setTimeout(()=>fail('Calculation stopped after 20 seconds. Try a simpler expression.'),20000);
  worker.postMessage(job);
 }catch{fail('Background workers are unavailable in this browser.');}
 return stop;
}
