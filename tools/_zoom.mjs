import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const files = process.argv.slice(2);
const b = await chromium.launch({args:["--no-sandbox"]});
const p = await b.newPage({viewport:{width:1240,height:400}});
const cells = files.map(f=>{
  const d = readFileSync(f).toString("base64");
  return `<figure><img src="data:image/png;base64,${d}"><figcaption>${f.split('/').slice(-2).join('/')}</figcaption></figure>`;
}).join("");
await p.setContent(`<style>body{background:#10171f;margin:0;padding:12px;display:flex;flex-wrap:wrap;gap:12px;font:10px monospace;color:#93a2b2}
img{image-rendering:pixelated;height:96px;background:repeating-conic-gradient(#1a1a1a 0 25%,#2a2a2a 0 50%) 0 0/10px 10px;border:1px solid #2b3d4e}
figure{margin:0;text-align:center}</style>${cells}`);
await p.screenshot({path:"/tmp/zoom.png", fullPage:true});
await b.close();
