import * as THREE from "three";
import { MindARThree } from "./mindar-image-three.prod.js";
const $ = s => document.querySelector(s), v = $("#v"), m = $("#m");
const blobs = new Map();
// Every memory is AES-GCM encrypted. The key travels only in the sticker's # part, which browsers never send to the host.
let [slug, code] = location.hash.slice(1).split(".");
try { if (code) localStorage.bookKey = code; else code = localStorage.bookKey; } catch {}
let PAGES = [], key;
const unb = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const open_ = async u => { const r = await fetch(u); if (!r.ok) throw Error(u); const b = new Uint8Array(await r.arrayBuffer()); return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, key, b.slice(12)); };
const jobs = new Map();
const blob = (u, type = "video/mp4") => { if (!jobs.has(u)) jobs.set(u, open_(u).then(b => { const o = URL.createObjectURL(new Blob([b], { type })); blobs.set(u, o); return o; }).catch(e => { jobs.delete(u); throw e; })); return jobs.get(u); };
let first = 0, mind;
(async () => {
  const go = $("#go"), play = $("#play");
  try {
    if (!code) throw Error("nokey");
    key = await crypto.subtle.importKey("raw", unb(code), "AES-GCM", false, ["decrypt"]);
    PAGES = JSON.parse(new TextDecoder().decode(await open_("m-list.bin"))).map(p => ({ ...p, video: p.video.replace("m/", "m-") }));
    first = Math.max(0, PAGES.findIndex(p => p.slug === slug)); const p = PAGES[first];
    if (PAGES.some(q => q.slug === slug)) { $("h1").textContent = p.title; $("#msg").textContent = "Tap below, then hold your phone over the photo in the book."; }
    [mind] = await Promise.all([blob("m-targets.bin", "application/octet-stream"), blob(p.video)]);
    go.textContent = "Open the camera"; go.disabled = play.disabled = false;
  } catch (e) { console.warn(e); go.style.display = play.style.display = "none"; $("#msg").textContent = e.message === "nokey" ? "Scan one of the little codes in the scrapbook to begin." : "This didn't load. Check your internet connection, then scan the code again."; }
})();
$("#play").onclick = () => watch(first);
function watch(i) { active = i; v.src = blobs.get(PAGES[i].video) || ""; v.dataset.i = i; v.muted = false; v.play().catch(() => {}); $("#full").style.display = "flex"; (function f() { if ($("#full").style.display !== "flex") return; drawFull(); requestAnimationFrame(f); })(); }

const VS = `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const FS = `uniform sampler2D map;uniform float t,r,k;uniform bool cut;varying vec2 u;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
void main(){vec2 p=u;
 p.x+=sin(p.y*42.+t*5.)*.012*(1.-r);                         // settles as it forms
 vec2 q=cut?vec2(clamp(p.x,.004,.996)*.5,p.y):p;
 float s=.0009;vec3 c=vec3(texture2D(map,q+vec2(s,0.)).r,texture2D(map,q).g,texture2D(map,q-vec2(s,0.)).b);
 float a;
 if(cut){a=smoothstep(.25,.7,texture2D(map,vec2(q.x+.5,q.y)).r);}
 else{vec2 e=min(u,1.-u);a=mix(1.,smoothstep(0.,.13,min(e.x,e.y)),k);}
 float line=.94+.06*sin(u.y*520.-t*3.);
 float front=smoothstep(0.,.18,r*1.2-u.y);                   // draws upward
 float edge=front*(1.-smoothstep(.0,.22,r*1.2-u.y-.06));
 c=c*mix(1.,line,k)+vec3(1.,.72,.3)*edge*.7+vec3(.05,.09,.09)*k;
 gl_FragColor=vec4(c,a*front*mix(1.,.94,k));
}`;
let ar, tex, views = [], active = -1, clock = new THREE.Clock();
const spriteTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), G = g.createRadialGradient(32,32,0,32,32,32); G.addColorStop(0,"rgba(255,226,160,1)"); G.addColorStop(.3,"rgba(255,196,96,.55)"); G.addColorStop(1,"rgba(255,180,70,0)"); g.fillStyle = G; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();

function makeView(p, i) {
  const a = ar.addAnchor(i), H = 1 / p.aspect, hinge = new THREE.Group(), cut = p.mode === "standup";
  hinge.position.y = cut ? -H * .3 : -H / 2; a.group.add(hinge);
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, t: { value: 0 }, r: { value: 0 }, k: { value: 0 }, cut: { value: cut } } });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, H), mat); pl.position.y = H / 2; pl.renderOrder = 2; hinge.add(pl);
  const N = 24, pos = new Float32Array(N * 3), seed = [...Array(N)].map(() => [Math.random() - .5, Math.random() - .5, Math.random(), .5 + Math.random()]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(g, new THREE.PointsMaterial({ map: spriteTex, size: 8, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  dust.frustumCulled = false; dust.renderOrder = 3; a.group.add(dust);
  a.onTargetFound = () => show(i); a.onTargetLost = () => hide(i);
  return { p, H, hinge, mat, dust, pos, seed, x: 0 };
}
async function show(i) {
  if (active === i) return; active = i; const p = PAGES[i], w = views[i]; w.x = 0;
  $("#hint").classList.add("gone"); $("#cap b").textContent = p.title; $("#cap").style.opacity = 1;
  try {
    const src = await blob(p.video); if (active !== i) return;
    if (v.dataset.i !== String(i)) { v.src = src; v.dataset.i = i; }
    v.muted = !!p.music; await v.play();
    if (p.music) { const s = await blob(p.music); if (active !== i) return; if (m.dataset.s !== p.music) { m.src = s; m.dataset.s = p.music; } m.play(); } else m.pause();
  } catch (e) { if (e.name !== "AbortError") $("#cap b").textContent = "This memory didn't load. Move away, then try again."; }
}
function hide(i) { if (active !== i || $("#full").style.display === "flex") return; active = -1; v.pause(); m.pause(); $("#cap").style.opacity = 0; $("#hint").classList.remove("gone"); }
function step(dt, now) {
  const w = views[active]; if (!w) return;
  if (v.readyState >= 2 && v.dataset.i === String(active)) w.x += dt;
  const ez = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const cut = w.p.mode === "standup", form = ez(w.x / 1.5), lift = ez((w.x - (cut ? .2 : 1.6)) / 2);
  Object.assign(w.mat.uniforms.t, { value: now }); w.mat.uniforms.r.value = form; w.mat.uniforms.k.value = cut ? 1 : lift;
  w.hinge.rotation.x = THREE.MathUtils.degToRad(w.p.tilt) * lift;
  w.hinge.position.z = .02 + .1 * lift + Math.sin(now * 1.3) * .008 * lift;
  w.dust.material.opacity = .75 * lift;
  w.seed.forEach((s, j) => { const y = (s[2] + now * .07 * s[3]) % 1; w.pos[j*3] = s[0] * 1.05 + Math.sin(now * .7 + j) * .03; w.pos[j*3+1] = s[1] * w.H; w.pos[j*3+2] = y * .6; });
  w.dust.geometry.attributes.position.needsUpdate = true;
}
$("#go").onclick = async () => {
  const b = $("#go"); b.disabled = true; b.textContent = "Opening…";
  // Must happen inside the tap, or iOS keeps later clips silent.
  v.src = blobs.get(PAGES[first].video); v.dataset.i = ""; v.play().then(() => active < 0 && v.pause()).catch(() => {}); m.play().catch(() => {});
  try {
    navigator.storage?.persist?.();
    ar = new MindARThree({ container: $("#ar"), imageTargetSrc: mind, maxTrack: 1, uiLoading: "no", uiScanning: "no", uiError: "no", filterMinCF: .0005, filterBeta: .01, missTolerance: 12, warmupTolerance: 3 });
    tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.NoColorSpace; // shader outputs video color as is
    views = PAGES.map(makeView); await ar.start();
    $("#start").classList.add("gone"); $("#hint").classList.remove("gone");
    setTimeout(() => { if (!v.dataset.i) $("#help").classList.remove("gone"); }, 12000);
    ar.renderer.setAnimationLoop(() => { step(Math.min(.1, clock.getDelta()), clock.elapsedTime); ar.renderer.render(ar.scene, ar.camera); if ($("#full").style.display === "flex") drawFull(); });
  } catch (e) { console.error(e); b.disabled = false; b.textContent = "Try again"; $("#play").classList.add("main"); $("#msg").textContent = "The camera didn't open. Allow camera access and try again, or just play the video."; }
};
const fc = $("#full canvas"), fx = fc.getContext("2d");
// Cut-out clips carry their mask in the right half, so show only the left.
function drawFull() { const w = v.videoWidth / (PAGES[active]?.mode === "standup" ? 2 : 1); if (!w) return; if (fc.width !== w) { fc.width = w; fc.height = v.videoHeight; } fx.drawImage(v, 0, 0, w, v.videoHeight, 0, 0, w, v.videoHeight); }
$("#ar").onclick = () => { if (active >= 0) $("#full").style.display = "flex"; };
$("#full button").onclick = () => { $("#full").style.display = "none"; v.pause(); m.pause(); active = -1; $("#cap").style.opacity = 0; if (ar) $("#hint").classList.remove("gone"); };
$("#help").onclick = () => { $("#help").classList.add("gone"); watch(first); };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
window.__ar = () => ({ active, x: views[active]?.x, vt: v.currentTime });
