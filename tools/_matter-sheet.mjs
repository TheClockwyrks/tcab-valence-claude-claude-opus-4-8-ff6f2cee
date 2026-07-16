import { chromium } from "playwright";
import { serve } from "./verify.mjs";
const BASE="/runs/x/build", PORT=4333;
const server = await serve(PORT, BASE);
const b = await chromium.launch({args:["--no-sandbox"]});
const p = await b.newPage({viewport:{width:1280,height:720}});
p.on("pageerror",e=>console.log("PAGEERROR",e.message));
await p.goto(`http://127.0.0.1:${PORT}${BASE}/`,{waitUntil:"networkidle"});
await p.waitForFunction(()=>!!window.__valence);
await p.evaluate(()=>window.__valence.begin("nucleus-line"));
await p.waitForTimeout(200);
const info = await p.evaluate(()=>{
  const g = window.__valence.game;
  g.phase="round"; g.queue=[]; g.round=16;
  const kinds=["atom","dimer","polymer","noble","isotope","chelate","shroud","macromass"];
  const out=[];
  // Park one of each along the first run of the easy map, spaced out.
  kinds.forEach((k,i)=>{
    const u=g.makeUnit(k, i<1?6:4, 0, 40+i*78);
    u.baseSpeed=0;
    if(k==="shroud"||k==="chelate"||k==="noble") u.revealedUntil = (i%2===0)? g.time+999 : -1;
    g.units.push(u);
    out.push(`${k}@${Math.round(u.pos.x)},${Math.round(u.pos.y)} R=${(g.constructor,0)}`);
  });
  return {units:g.units.length, imgs: Object.keys(window).length};
});
console.log(info);
await p.waitForTimeout(600);
await p.screenshot({path:"/tmp/matter-sheet.png"});
await b.close(); server.close();
