/// <reference lib="webworker" />
import { renderSpace } from "./engine";
self.onmessage=({data})=>{try{const start=performance.now();const result=renderSpace(data.space,data.coarse);self.postMessage({id:data.id,key:data.key,result,ms:performance.now()-start});}catch(error){self.postMessage({id:data.id,key:data.key,error:(error as Error).message});}};
