// Static, offline comparison at the same 6 pixels/metre as the plan camera.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { BHL, BHW, BCR, T1, A_ACCESS_X, A_TIER } from '../src/config.js';
import { ovalPt } from '../src/layout.js';
const root = new URL('../', import.meta.url), out = new URL('docs/plans/', root);
const points = list => list.map(([x,z]) => (960 + 6*x).toFixed(2) + ',' + (540 + 6*z).toFixed(2)).join(' ');
const trace = Array.from({length:321}, (_,i) => { const p=ovalPt(i/40,T1.d0);return [p.x,p.z]; });
const measured = JSON.parse(fs.readFileSync(new URL('measurements.json',out)));
const ids=[53326,53327,53328,53329,53332,...Array.from({length:19},(_,i)=>53347+i)];
const segments=ids.map(id=>'<polyline points="'+points(measured.site.tracedOutline[id])+'"/>').join('');
const prior=execFileSync('git',['show','5471d0d:src/config.js'],{cwd:root,encoding:'utf8'});
const C=await import('data:text/javascript;base64,'+Buffer.from(prior).toString('base64'));
const before=[];
for(let i=0;i<=320;i++){
 const u=i/40%8,seg=Math.floor(u),f=u-seg,cx=C.BHL-C.BCR,cz=C.BHW-C.BCR,r=C.BCR+C.T1.d0;
 if(seg===0)before.push([C.BHL+C.T1.d0,-cz+2*cz*f]);
 else if(seg===2)before.push([cx-2*cx*f,C.BHW+C.T1.d0]);
 else if(seg===4)before.push([-C.BHL-C.T1.d0,cz-2*cz*f]);
 else if(seg===6)before.push([-cx+2*cx*f,-C.BHW-C.T1.d0]);
 else { const a=(seg-1)/2*Math.PI/2+f*Math.PI/2; before.push([(seg===1||seg===7?cx:-cx)+r*Math.cos(a),(seg===1||seg===3?cz:-cz)+r*Math.sin(a)]); }
}
const overlay='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><g fill="none"><polyline stroke="#da3b39" stroke-width="3" stroke-dasharray="10 6" points="'+points(before)+'"/><g stroke="#006acb" stroke-width="5">'+segments+'</g><polyline stroke="#00b881" stroke-width="2.5" points="'+points(trace)+'"/></g></svg>';
fs.writeFileSync(new URL('footprint-overlay.svg',out),overlay);
const mainOverlay='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><g fill="none" stroke="#00a977" stroke-width="2">'+A_ACCESS_X.map(x=>'<polyline points="'+points([[x,-BHW-T1.d0],[x,-BHW-A_TIER.dEnd]])+'"/>').join('')+'</g></svg>';
fs.writeFileSync(new URL('main-access-overlay.svg',out),mainOverlay);
fs.writeFileSync(new URL('index.html',out),String.raw`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CSKA stadium — architectural plan review</title>
<style>
*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f4f3ef;color:#252525}main{max-width:1440px;margin:auto;padding:24px}h1{font-size:28px;margin:0 0 12px}h2{font-size:21px}a{color:#9f1426}p{max-width:1000px}label{display:inline-flex;align-items:center;gap:8px;margin:8px 18px 8px 0}select,button{font:inherit;padding:6px}.stage{position:relative;aspect-ratio:16/9;background:white;border:1px solid #ccc}.stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.stage #render{opacity:.35}.pairs{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pairs img,.reference{width:100%;display:block}figure{margin:0}figcaption{padding:8px 0;color:#444}input[type=range]{width:180px}.legend{display:flex;gap:22px;flex-wrap:wrap}.old{color:#b02e2c}.new{color:#00764e}.pdf{color:#006acb}@media(max-width:650px){main{padding:14px}.pairs{grid-template-columns:1fr}h1{font-size:24px}}
</style><main>
<h1>Stadium model aligned to the supplied plans</h1>
<p>The site and floor drawings calibrate the inner bowl and the lower main stand. The images below share a 105 m pitch, a common origin and scale. The PDFs are floor/concourse cuts: their outside boundary is <strong>not a validated roof outline</strong>.</p>
<p><a href="REPORT.md">Measurements, changes and remaining differences</a> · <a href="sources/BULGARIAN-ARMY-STADIUM-SITE-PLAN.pdf">Site PDF</a> · <a href="sources/BULGARIAN-ARMY-STADIUM-FLOOR-PLAN.pdf">Floor PDF</a> · <a href="../../index.html?intro=0">Open 3D stadium</a></p>
<label>Drawing <select id="drawing"><option value="site">Site</option><option value="floor">Main-stand floor</option></select></label>
<label>Model <select id="phase"><option value="after">Corrected</option><option value="before">Before</option></select></label>
<label>Model opacity <input id="opacity" type="range" min="0" max="100" value="35"><output id="value">35%</output></label>
<label><input id="lines" type="checkbox" checked>Measured outline / stair axes</label>
<div class="stage"><img id="reference" src="site-registered.jpg" alt="Site drawing registered to the pitch"><img id="render" src="after/plan.jpg" alt="Model seen vertically with its roof hidden"><img id="overlay" src="footprint-overlay.svg" alt="Traced and reconstructed inner bowl outlines"></div>
<p class="legend"><span class="old">Dashed red: previous inner outline</span><span class="pdf">Blue: PDF trace</span><span class="new">Green: corrected outline / main stair axes</span></p>
<p>The outline marks the common front-wall datum. Raised corner platforms and the cut-back vehicle-access corners remain based on photographs. Outer facades, the park and enclosed rooms still differ from the drawings; see the report. Their accuracy is not implied by the inner-outline fit.</p>
<h2>Main stand</h2><div class="pairs"><figure><img src="before/main-stand.jpg" alt="Main stand before"><figcaption>Before: shared 0.80 m row depth and photo-estimated aisle positions.</figcaption></figure><figure><img src="after/main-stand.jpg" alt="Corrected main stand"><figcaption>After: 0.90 m row depth, seven measured access axes and three stair treads per row.</figcaption></figure></div>
<h2>Corner Г–В</h2><div class="pairs"><figure><img src="before/corner-g-v.jpg" alt="Corner before"><figcaption>Before</figcaption></figure><figure><img src="after/corner-g-v.jpg" alt="Corner after"><figcaption>Corrected radius and bowl proportions; folded seats and the dividing fence retained.</figcaption></figure></div>
<h2>Corner В–Б</h2><div class="pairs"><img src="before/corner-v-b.jpg" alt="Corner before"><img src="after/corner-v-b.jpg" alt="Corner after"></div>
<h2>Roof-on overview</h2><div class="pairs"><img src="before/aerial.jpg" alt="Aerial before"><img src="after/aerial.jpg" alt="Aerial after"></div>
<h2>Floor-plan detail</h2><img class="reference" src="main-floor-reference.jpg" alt="Supplied main-stand floor plan with stair cores, rooms and projected seating">
<p>Source drawings supplied by the user on 28 December 2026. Revision, floor designation and as-built status are not established. This remains an interactive reconstruction awaiting club verification.</p>
</main><script>
const $=id=>document.getElementById(id);
function update(){const floor=$('drawing').value==='floor';$('reference').src=floor?'floor-registered.jpg':'site-registered.jpg';$('render').src=$('phase').value+'/plan.jpg';$('render').style.opacity=$('opacity').value/100;$('value').value=$('opacity').value+'%';$('overlay').src=floor?'main-access-overlay.svg':'footprint-overlay.svg';$('overlay').hidden=!$('lines').checked;}
for(const id of ['drawing','phase','opacity','lines'])$(id).addEventListener('input',update);
update();
</script></html>`);
console.log('Plan comparison written to docs/plans/index.html; first edge '+(2*(BHL+T1.d0)).toFixed(2)+' × '+(2*(BHW+T1.d0)).toFixed(2)+' m, corner R '+(BCR+T1.d0).toFixed(2)+' m.');
