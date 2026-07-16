import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const [file, x, y, w, h, scale] = process.argv.slice(2);
const b = await chromium.launch({args:["--no-sandbox"]});
const p = await b.newPage({viewport:{width:Math.round(w*scale),height:Math.round(h*scale)}});
const d = readFileSync(file).toString("base64");
await p.setContent(`<style>body{margin:0;overflow:hidden}img{image-rendering:pixelated;position:absolute;left:${-x*scale}px;top:${-y*scale}px;width:${1280*scale}px}</style><img src="data:image/png;base64,${d}">`);
await p.screenshot({path:"/tmp/crop.png"});
await b.close();
