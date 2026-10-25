import { useState } from "react";
import { SpaceWorkspace } from "./SpaceWorkspace";
import { detectDimension, scalar } from "./engine";
import { ReferenceHome } from "./ReferenceHome";

export function CosmicHome({onWorkbench}:{onWorkbench:()=>void}){
 const selection=1;
 const [workspace,setWorkspace]=useState<{n:number;expression:string}|null>(null);
 const open=(n:number,expression='')=>{setWorkspace({n,expression});window.scrollTo({top:0});};
 if(workspace)return <><button className="cosmic-back" onClick={()=>setWorkspace(null)}>← Explore dimensions</button><SpaceWorkspace key={`${workspace.n}:${workspace.expression}`} initialDimension={workspace.n} initialExpression={workspace.expression} onWorkbench={onWorkbench}/></>;
 return <ReferenceHome open={n=>open(n)} submit={expression=>{if(!expression.trim()){open(selection);return;}const n=detectDimension(expression);if(n>3)throw Error('Use a dimension preset for higher-dimensional shapes.');scalar(expression.replace(/^[yz]\s*=/,''),n===3?['x','y']:['x']);open(n,expression);}}/>;
}
