var l=(t)=>t.replace(/₦/g,"NGN ").replace(/[^\x20-\x7E]/g,"-").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");class he{pages=[];page;constructor(t=!0){this.page={width:t?842:595,height:t?595:842,ops:[]},this.pages.push(this.page)}newPage(t=!0){return this.page={width:t?842:595,height:t?595:842,ops:[]},this.pages.push(this.page),this}get w(){return this.page.width}get h(){return this.page.height}text(t,s,r,i=11,e=!1,n=0.12){return this.page.ops.push(`BT /${e?"F2":"F1"} ${i} Tf ${n} g 1 0 0 1 ${t} ${this.h-s} Tm (${l(r)}) Tj ET`),this}paragraph(t,s,r,i,e=10,n=14,g=0.25){let o=r.split(/\s+/),a="",p=s;for(let h of o)if((a+" "+h).trim().length>i&&a)this.text(t,p,a,e,!1,g),p+=n,a=h;else a=(a+" "+h).trim();if(a)this.text(t,p,a,e,!1,g),p+=n;return p}line(t,s,r,i,e=0.7,n=0.35){return this.page.ops.push(`${n} G ${e} w ${t} ${this.h-s} m ${r} ${this.h-i} l S`),this}rect(t,s,r,i,e=0.9,n=0.2,g){let o=this.h-s-i;if(g!=null)this.page.ops.push(`${g} g ${t} ${o} ${r} ${i} re f`);return this.page.ops.push(`${n} G ${e} w ${t} ${o} ${r} ${i} re S`),this}titleBlock(t,s){let i=26+t.length*15,e=this.w-300-28,n=this.h-i-28;return this.rect(e,n,300,i,1.1,0.15,0.97),this.text(e+10,n+17,"ARCHSPHERE",11,!0,0.1),this.text(e+110,n+17,s.toUpperCase(),9,!0,0.45),this.line(e,n+24,e+300,n+24,0.7,0.4),t.forEach(([g,o],a)=>{this.text(e+10,n+40+a*15,g,8,!1,0.45),this.text(e+105,n+40+a*15,o.slice(0,42),9,!0,0.12)}),this}frame(){return this.rect(20,20,this.w-40,this.h-40,1.2,0.25),this.rect(26,26,this.w-52,this.h-52,0.5,0.55),this}build(){let t=[],s=(h)=>(t.push(h),t.length),r=s("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),i=s("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"),e=[];for(let h of this.pages){let u=h.ops.join(`
`),c=s(`<< /Length ${u.length} >>
stream
${u}
endstream`);e.push(s(`<< /Type /Page /Parent PAGES_ID 0 R /MediaBox [0 0 ${h.width} ${h.height}] /Resources << /Font << /F1 ${r} 0 R /F2 ${i} 0 R >> >> /Contents ${c} 0 R >>`))}let n=s(`<< /Type /Pages /Kids [${e.map((h)=>`${h} 0 R`).join(" ")}] /Count ${e.length} >>`),g=s(`<< /Type /Catalog /Pages ${n} 0 R >>`),o=`%PDF-1.4
`,a=[];t.forEach((h,u)=>{a.push(o.length),o+=`${u+1} 0 obj
${h.replace(/PAGES_ID/g,String(n))}
endobj
`});let p=o.length;o+=`xref
0 ${t.length+1}
0000000000 65535 f 
`;for(let h of a)o+=`${String(h).padStart(10,"0")} 00000 n 
`;return o+=`trailer
<< /Size ${t.length+1} /Root ${g} 0 R >>
startxref
${p}
%%EOF`,new Blob([o],{type:"application/pdf"})}download(t){let s=URL.createObjectURL(this.build()),r=document.createElement("a");r.href=s,r.download=t,r.click(),setTimeout(()=>URL.revokeObjectURL(s),4000)}}
export{he};
