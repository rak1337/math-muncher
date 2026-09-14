/** Read at save time so another tab's completed save is preserved. This is not an atomic cross-tab transaction. */
export function appendStoredSnapshot<T>(storage:Pick<Storage,'getItem'|'setItem'>,key:string,record:T,parse:(source:string)=>T[]):T[]{
 const latest=parse(storage.getItem(key)??'[]');
 const next=[record,...latest].slice(0,20);
 storage.setItem(key,JSON.stringify(next));
 return next;
}
