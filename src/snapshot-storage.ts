/** Read at save time so another tab's completed save is preserved. This is not an atomic cross-tab transaction. */
export function appendStoredSnapshot<T>(storage:Pick<Storage,'getItem'|'setItem'>,key:string,record:T,parse:(source:string)=>T[]):T[]{
 const latest=parse(storage.getItem(key)??'[]');
 const next=[record,...latest].slice(0,20);
 storage.setItem(key,JSON.stringify(next));
 return next;
}

/** All cooperating tabs use the same origin-scoped lock before reading or writing. */
export async function saveSnapshot<T>(storage:Pick<Storage,'getItem'|'setItem'>,key:string,record:T,parse:(source:string)=>T[],locks:Pick<LockManager,'request'>|null|undefined=typeof navigator==='undefined'?undefined:navigator.locks):Promise<T[]>{
 if(!locks)throw Error('Safe browser saving requires Web Locks. Export this snapshot as a file instead.');
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 try{return await locks.request(`axioryn:snapshot:${key}`,{mode:'exclusive',signal:controller.signal},()=>appendStoredSnapshot(storage,key,record,parse));}
 catch(error){if(controller.signal.aborted)throw Error('Another tab is holding the save lock. Try again or export this snapshot.');throw error;}
 finally{clearTimeout(timeout);}
}
