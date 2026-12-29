function Ta(t){let e=t;if(typeof e.toBase64==="function")return e.toBase64();let a=32768,r="";for(let n=0;n<t.length;n+=a){let o=t.subarray(n,n+a);r+=String.fromCharCode.apply(null,o)}return btoa(r)}async function ot(t){let e=new Uint8Array(await t.arrayBuffer());return{dataBase64:Ta(e),mimeType:t.type||"application/octet-stream"}}
export{Ta,ot};
