import { readFileSync } from "node:fs";
import zlib from "node:zlib";
export function readPNG(f){const b=readFileSync(f);let o=8,w,h,ct,idat=[];
while(o<b.length){const len=b.readUInt32BE(o);const t=b.toString("ascii",o+4,o+8);
if(t==="IHDR"){w=b.readUInt32BE(o+8);h=b.readUInt32BE(o+12);ct=b[o+17];}
if(t==="IDAT")idat.push(b.subarray(o+8,o+8+len));o+=12+len;}
const raw=zlib.inflateSync(Buffer.concat(idat));const ch=ct===6?4:ct===2?3:ct===4?2:1;
const stride=w*ch;const px=Buffer.alloc(w*h*ch);let p=0;
for(let y=0;y<h;y++){const ft=raw[p++];for(let x=0;x<stride;x++){
const a=x>=ch?px[y*stride+x-ch]:0,bb=y>0?px[(y-1)*stride+x]:0,c=(x>=ch&&y>0)?px[(y-1)*stride+x-ch]:0;
let v=raw[p+x];if(ft===1)v+=a;else if(ft===2)v+=bb;else if(ft===3)v+=(a+bb)>>1;
else if(ft===4){const pa=Math.abs(bb-c),pb=Math.abs(a-c),pc=Math.abs(a+bb-2*c);v+=(pa<=pb&&pa<=pc)?a:(pb<=pc?bb:c);}
px[y*stride+x]=v&255;}p+=stride;}
return {w,h,ch,px};}
