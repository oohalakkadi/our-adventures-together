import * as THREE from "three";
import { MindARThree } from "./mindar-image-three.prod.js";
const $ = s => document.querySelector(s), v = $("#v"), cam = $("#cam");
const Q = new URLSearchParams(location.search);
// Every memory is AES-GCM encrypted. The key travels only in the sticker's # part, which browsers never send to the host.
let [slug, code] = location.hash.slice(1).split(".");
try { if (code) localStorage.bookKey = code; else code = localStorage.bookKey; } catch {}
const home = navigator.standalone || matchMedia("(display-mode: standalone)").matches; // opened from the Home Screen: watch for every photo
const unb = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
let key;
const unlock = async u => { const r = await fetch(u); if (!r.ok) throw Error(u); const b = new Uint8Array(await r.arrayBuffer()); return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, key, b.slice(12)); };
const jobs = new Map();
const blob = (u, type = "video/mp4") => { if (!jobs.has(u)) jobs.set(u, unlock(u).then(b => URL.createObjectURL(new Blob([b], { type }))).catch(e => { jobs.delete(u); throw e; })); return jobs.get(u); };

let PAGES = [], first = 0, ar, tex, views = [], active = -1, sound = false, started = false, seen = false;
const say = t => { $("#msg").textContent = t; }, hint = t => { $("#hint").textContent = t; $("#hint").classList.toggle("gone", !t); };

// Full-quality camera on screen, small copy for tracking. Size is read from live frames, because iPhones report it sideways at first.
class AR extends MindARThree {
  async _startVideo() {
    await camReady; const s = 640 / Math.max(cam.videoWidth, cam.videoHeight), c = document.createElement("canvas");
    c.width = c.videoWidth = Math.round(cam.videoWidth * s); c.height = c.videoHeight = Math.round(cam.videoHeight * s);
    this.src = [cam.videoWidth, cam.videoHeight]; c.style.cssText = "position:absolute;opacity:0;pointer-events:none"; this.video = c; this.g = c.getContext("2d", { alpha: false }); this.container.append(c); this.copy();
  }
  copy() { if (cam.readyState >= 2) this.g.drawImage(cam, 0, 0, this.video.width, this.video.height); }
}
const openCam = async () => {
  cam.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } });
  await cam.play(); let last = "", same = 0;
  while (same < 3) { await new Promise(r => requestAnimationFrame(r)); const d = cam.videoWidth + "x" + cam.videoHeight; same = cam.videoWidth && d === last ? same + 1 : 0; last = d; }
};
let camReady;

const VS = `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const FS = `uniform sampler2D map;uniform float r;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(map,u).rgb,r);}`;
function makeView(p, i) {
  const a = ar.addAnchor(i), mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: tex }, r: { value: 0 } } });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1 / p.aspect), mat); a.group.add(pl); // exactly the photo's size, flat on it
  a.onTargetFound = () => show(i); a.onTargetLost = () => hide(i); return { p, mat, pl, a };
}
async function show(i) {
  if (active === i) return; active = i; seen = true; views[i].mat.uniforms.r.value = 0; $("#help").classList.add("gone");
  try {
    const src = await blob(views[i].p.video); if (active !== i) return;
    if (v.dataset.i !== String(i)) { v.src = src; v.dataset.i = i; }
    v.muted = !sound; await v.play().catch(e => { if (e.name === "NotAllowedError") { v.muted = true; sound = false; return v.play(); } throw e; });
    hint(sound ? "" : "Tap for sound");
  } catch (e) { if (e.name !== "AbortError") hint("This memory didn't load. Move away, then try again."); }
}
function hide(i) { if (active !== i || $("#full").style.display === "flex") return; active = -1; v.pause(); hint("Point at the photo"); }

async function begin() {
  if (started) return; started = true; $("#go").classList.add("off"); $("#holo").classList.add("off"); $("#lock").classList.add("off"); $("#play").classList.add("off"); say("Opening the camera…");
  try {
    camReady = openCam(); camReady.catch(() => {});
    const which = home || !slug ? null : PAGES[first], list = which ? [which] : PAGES;
    const mind = await blob(which ? which.target : PAGES.all, "application/octet-stream");
    ar = new AR({ container: $("#ar"), imageTargetSrc: mind, maxTrack: 1, uiLoading: "no", uiScanning: "no", uiError: "no", filterMinCF: +Q.get("cf") || .001, filterBeta: +Q.get("b") || 100, missTolerance: 8, warmupTolerance: 2 });
    ar.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.NoColorSpace;
    views = list.map(makeView); await camReady; $("#start").classList.add("gone"); hint("Getting ready…");
    await ar.start(); if (active < 0) hint("Point at the photo"); window.t1 = performance.now();
    setTimeout(() => { if (!seen) $("#help").classList.remove("gone"); }, 8000);
    ar.renderer.setAnimationLoop(() => {
      ar.copy(); const w = views[active]; if (w && v.readyState >= 2 && v.dataset.i === String(active)) { const u = w.mat.uniforms.r; u.value = Math.min(1, u.value + .12); }
      ar.renderer.render(ar.scene, ar.camera); if ($("#full").style.display === "flex") drawFull();
    });
    
    if ("serviceWorker" in navigator) setTimeout(() => navigator.serviceWorker.register("sw.js"), 4000);
  } catch (e) {
    console.warn(e); started = false; $("#start").classList.remove("gone"); hint(""); $("#go").classList.remove("off"); $("#play").classList.remove("off"); $("#go").textContent = PAGES[first]?.holo ? "Play it on the photo" : "Open the camera";
    say(/NotAllowed|NotFound|NotReadable/.test(e.name) ? "The camera didn't open. Allow camera access and try again, or just play the video." : "That didn't load. Check your internet connection and try again.");
  }
}
const fc = $("#full canvas"), fx = fc.getContext("2d");
function drawFull() { const w = v.videoWidth; if (!w) return; if (fc.width !== w) { fc.width = w; fc.height = v.videoHeight; } fx.drawImage(v, 0, 0); }
async function watch() {
  sound = true; v.muted = false; const i = views.length === 1 ? 0 : first, p = PAGES[first]; $("#full").style.display = "flex"; $("#help").classList.add("gone");
  if (ready !== v.src) v.src = ready || await blob(p.video); v.dataset.i = i; v.play().catch(() => {}); (function f() { if ($("#full").style.display !== "flex") return; drawFull(); requestAnimationFrame(f); })();
}
// Apple's built-in AR viewer: the hologram is fixed in the room, so you can walk around it.
function offer(p) {
  const T = "model/vnd.usdz+zip", b = $("#holo"), s = $("#lock"), urls = {};
  const get = (k, el, label) => { if (!p[k]) return; el.classList.remove("off"); el.disabled = true; blob(p[k], T).then(u => { urls[k] = u; el.disabled = false; el.textContent = label; }).catch(() => { el.textContent = "Couldn't load it. Tap to try again"; el.disabled = false; }); };
  const labels = { holo: "Release the hologram", holoPhoto: "Try it locked to the photo" };
  const open = (k, el) => { if (!urls[k]) return get(k, el, labels[k]); const a = document.createElement("a"); a.rel = "ar"; a.href = urls[k]; a.append(document.createElement("img")); a.download = "hologram.usdz"; a.click(); };
  say("Lay the book flat and point your phone at the page. Give it a moment to appear, then move around it."); b.textContent = "Getting it ready…"; s.textContent = "Loading…"; get("holo", b, labels.holo); b.onclick = () => open("holo", b); s.onclick = () => open("holoPhoto", s);
  get("holoPhoto", s, labels.holoPhoto);
  $("#go").classList.remove("off"); $("#go").classList.add("alt"); $("#go").textContent = "Play it on the photo";
}
let ready;
$("#ar").onclick = () => { if (sound || active < 0) return; sound = true; v.muted = false; v.play().catch(() => {}); hint(""); };
$("#go").onclick = begin; $("#play").onclick = $("#help").onclick = watch;
$("#full button").onclick = () => { $("#full").style.display = "none"; v.pause(); active = -1; if (ar) hint("Point at the photo"); };
addEventListener("pagehide", () => cam.srcObject?.getTracks().forEach(t => t.stop()));
document.addEventListener("visibilitychange", () => { if (!document.hidden && ar) { cam.play().catch(() => {}); if (active >= 0) v.play().catch(() => {}); } });
window.addEventListener("resize", () => { if (ar?.src && cam.videoWidth && (cam.videoWidth > cam.videoHeight) !== (ar.src[0] > ar.src[1])) location.reload(); }); // phone turned: start over at the right shape
window.__ar = () => { const w = views[active]; let q = null; if (w) { w.pl.updateWorldMatrix(true, false); const H = .5 / w.p.aspect; q = [[-.5, H], [.5, H], [.5, -H], [-.5, -H]].map(([x, y]) => { const z = new THREE.Vector3(x, y, 0).applyMatrix4(w.pl.matrixWorld).project(ar.camera); return [(z.x + 1) / 2 * innerWidth, (1 - z.y) / 2 * innerHeight]; }); } return { active, r: w?.mat.uniforms.r.value, vt: v.currentTime, muted: v.muted, q, ct: cam.currentTime }; };

(async () => {
  try {
    if (!code) throw Error("nokey");
    key = await crypto.subtle.importKey("raw", unb(code), "AES-GCM", false, ["decrypt"]);
    const B = JSON.parse(new TextDecoder().decode(await unlock("m-list.bin"))); PAGES = B.pages; PAGES.all = B.all;
    const n = PAGES.findIndex(p => p.slug === slug); first = Math.max(0, n); if (n < 0) slug = "";
    if (slug && !home) $("h1").textContent = PAGES[first].title;
    blob(PAGES[first].video).then(u => { ready = u; }).catch(() => {});
    const p = PAGES[first], ar3 = document.createElement("a").relList?.supports?.("ar") && !home && slug;
    if (ar3 && p.holo) offer(p); else begin();
  } catch (e) { console.warn(e); say(e.message === "nokey" ? "Scan one of the little codes in the scrapbook to begin." : "This didn't load. Check your internet connection, then scan the code again."); }
})();
