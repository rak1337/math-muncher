const FORMAT='axioryn-encrypted-v1';
const encoder=new TextEncoder();
const base64=(bytes:Uint8Array)=>{let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
const decode=(value:unknown)=>{if(typeof value!=='string'||value.length>360000||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw Error('Invalid encrypted file.');return Uint8Array.from(atob(value),c=>c.charCodeAt(0));};
async function derive(password:string,salt:Uint8Array<ArrayBuffer>){
 if(password.length<12||password.length>1024)throw Error('Use a passphrase of 12–1024 characters.');
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptExperiment(source:string,password:string){
 const data=encoder.encode(source);if(data.length>262144)throw Error('Experiment exceeds 256 KB.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await derive(password,salt);
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(FORMAT),tagLength:128},key,data);
 return JSON.stringify({format:FORMAT,kdf:'PBKDF2-SHA256',iterations:600000,cipher:'AES-256-GCM',salt:base64(salt),iv:base64(iv),ciphertext:base64(new Uint8Array(ciphertext))});
}
export async function openExperimentFile(source:string,password:string){
 if(source.length>524288)throw Error('File exceeds 512 KB.');
 const envelope=JSON.parse(source);
 if(envelope?.format!==FORMAT)return source;
 if(envelope.kdf!=='PBKDF2-SHA256'||envelope.iterations!==600000||envelope.cipher!=='AES-256-GCM')throw Error('Unsupported encryption settings.');
 const salt=decode(envelope.salt),iv=decode(envelope.iv),ciphertext=decode(envelope.ciphertext);
 if(salt.length!==16||iv.length!==12||ciphertext.length<16||ciphertext.length>262160)throw Error('Invalid encrypted file.');
 const key=await derive(password,salt);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(FORMAT),tagLength:128},key,ciphertext));}
 catch{throw Error('Cannot decrypt: the passphrase is incorrect or the file has been altered.');}
}
