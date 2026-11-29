"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { animate, stagger } from "motion";
import { PublicCtaLink } from "./PublicCtaLink";
const ASSET = (id: string) =>
  `https://wbarljqnwyapytycfglm.supabase.co/storage/v1/object/public/canvas_assets/c5b084d7-d978-4942-8775-19c92226e9c1/${id}.svg`;
const PEEPS = [
  "381d6479-f5b5-49ca-82f3-474c87c62996",
  "9df39fca-20db-4273-bf7e-488d04a13321",
  "3c8ee64a-67b3-4a2c-84d5-c665c725e7c5",
  "3ccafa92-f479-4885-a6fb-0af92993b7f6",
  "735686b6-9bd5-4ab1-9fe6-59c50b5e2eb0",
  "3f775475-8920-4f55-b7c1-16bf192a0b1f",
  "b56ceaf5-7fb3-40a2-bb1a-d41c547c71ca",
  "4bd0452d-b321-4488-b57a-0c52dc73ceb1",
  "5d3553c5-a46f-4238-bcb5-02ff60b0f907",
  "6669baf9-e6d8-476b-abd4-e3d52517aee8",
  "2a2fffcb-9e4e-4610-a2ec-c2c334e29001",
  "742a5c0b-c77f-4ab3-96eb-dbca387f5ff8",
  "da0b3073-d6fd-46d2-a1f6-747fbfedf2b1",
  "d9738cd5-9685-47c4-9eab-e004c4d83776",
  "706557e0-8408-4b07-bcab-2968cf4c493e",
  "45a054f3-181d-4746-983d-12be5078e2f0",
  "38ab3806-883c-4868-9198-a1db96941d06",
  "6a165ed6-e6e5-4695-9aff-bd2cd51c4b1e",
  "c5d7e55b-3899-4297-8632-a5f6a186ac05",
  "25b3470e-e046-42f5-9b36-591d37e72d28",
].map(ASSET);
interface SignalItem {
  tag: string;
  tc: "caution" | "route" | "plain";
  signal: string;
  lab: string;
  line: string;
  rtag: string;
  rc: "caution" | "route" | "plain";
  reply: string;
}
const INTERVIEW_SIGNALS: SignalItem[] = [
  {
    tag: "Resume",
    tc: "route",
    signal: "Built CampusRide with Next.js & SQL",
    lab: "Maya · Follow-up",
    line: "How did you prevent double-booking?",
    rtag: "8.9 / 10",
    rc: "route",
    reply: "Row-level locks inside a transaction.",
  },
  {
    tag: "Expertise",
    tc: "caution",
    signal: "Claimed Frontend + AI model earlier",
    lab: "Maya · Cross-check",
    line: "How'd you connect the model to UI?",
    rtag: "Clear",
    rc: "route",
    reply: "Streamed JSON over FastAPI + worker.",
  },
  {
    tag: "Ethics",
    tc: "caution",
    signal: "Unmasked PII logs before demo day",
    lab: "Maya · Scenario",
    line: "Teammate wants to ship anyway. Your call?",
    rtag: "9.4 / 10",
    rc: "route",
    reply: "Block deploy & scrub logs immediately.",
  },
  {
    tag: "Delivery",
    tc: "plain",
    signal: "136 WPM · steady pace · 0 long pauses",
    lab: "Maya · Report",
    line: "Signed QR readiness credential",
    rtag: "Verified",
    rc: "route",
    reply: "Ready for Full Stack loops.",
  },
];
const HERO_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400..600;1,8..60,400..600&display=swap');
.dch{--base:#ffffff;--c1:#b5d98c;--c2:#8cc5a6;--c3:#d2efe0;--c4:#eef7f2;--ac:29,115,71;--route2:#165b38;--tint:#eaf4ee;--rline:#cde7d8;--route:rgb(var(--ac));--panel:#ffffff;--ink:#131a15;--ink2:#3c453f;--muted:#5c6660}
.dch,.dch *{box-sizing:border-box}
.dch{position:relative;width:100%;height:780px;overflow:hidden;background:var(--base);color:var(--ink);contain:layout paint}
.dch .bg{position:absolute;inset:0;overflow:hidden;background:var(--base)}
.dch .bg i{position:absolute;border-radius:50%;filter:blur(80px);opacity:.16;will-change:transform}
.dch .b1{left:-14%;top:50%;width:58%;height:84%;background:var(--c1);animation:dch-d1 24s ease-in-out infinite alternate}
.dch .b2{left:24%;top:60%;width:54%;height:76%;background:var(--c2);animation:dch-d2 28s ease-in-out infinite alternate}
.dch .b3{right:-16%;top:44%;width:56%;height:88%;background:var(--c3);animation:dch-d3 26s ease-in-out infinite alternate}
.dch .b4{left:52%;top:54%;width:26%;height:36%;background:var(--c4);animation:dch-d2 20s ease-in-out infinite alternate-reverse}
.dch .dome{position:absolute;left:-28%;right:-28%;top:-54%;height:114%;border-radius:50%;background:radial-gradient(closest-side,#fff 66%,rgba(255,255,255,.88) 80%,rgba(255,255,255,0) 100%)}
@keyframes dch-d1{to{transform:translate(9%,-7%) scale(1.08)}}
@keyframes dch-d2{to{transform:translate(-8%,-5%) scale(1.1)}}
@keyframes dch-d3{to{transform:translate(-7%,6%) scale(1.06)}}
.dch .fx{position:absolute;z-index:3;left:0;top:0;width:100%;height:100%;pointer-events:none}
.dch .hero{position:relative;z-index:6;padding:36px 16px 0;text-align:center}
.dch .kick{display:inline-flex;align-items:center;gap:10px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink2)}
.dch .kick i{width:6px;height:6px;border-radius:50%;background:var(--route);box-shadow:0 0 0 4px rgba(var(--ac),.16)}
.dch h1{margin:16px auto 0;max-width:1240px;font-family:"Source Serif 4",ui-serif,Georgia,serif;font-size:clamp(34px,8.2vw,48px);line-height:1.05;letter-spacing:-0.03em;font-weight:400}
@media (min-width:768px){.dch h1{font-size:clamp(36px,4.7vw,70px);white-space:nowrap}}
.dch h1 .w{display:inline-block}
.dch h1 em{font-style:italic;color:var(--route)}
.dch .ph{position:relative;white-space:nowrap}
.dch .ph::after{content:"";position:absolute;z-index:-1;left:-.04em;right:-.04em;bottom:.09em;height:.3em;border-radius:.08em;background:var(--rline);transform:scaleX(0);transform-origin:0 50%;opacity:0}
.dch .ph.hit::after{animation:dch-mark 1.8s cubic-bezier(.5,0,.2,1)}
.dch .ph.lit::after{transform:none;opacity:1}
@keyframes dch-mark{0%{transform:scaleX(0);opacity:1}28%{transform:scaleX(1);opacity:1}76%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
.dch .lead{max-width:680px;margin:18px auto 0;font-size:17px;line-height:1.6;color:var(--muted)}
.dch .ctas{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:24px}
.dch .hbtn{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 22px;border-radius:12px;border:1px solid rgba(19,26,21,.12);background:#ffffff;color:var(--ink);font-size:15px;font-weight:600;transition:background .2s,box-shadow .3s}
.dch .hbtn:hover{background:#f6f8f7}
.dch .hbtn.pri{border-color:transparent;background:var(--route);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 10px 24px -10px rgba(var(--ac),.75)}
.dch .hbtn.pri:hover{background:var(--route2)}
.dch .beacon{position:absolute;z-index:5;left:50%;top:356px;width:58px;height:58px;margin-left:-29px}
.dch .btile{width:100%;height:100%;border-radius:16px;background:#ffffff;display:grid;place-items:center;padding:8px;overflow:hidden;box-shadow:0 0 0 6px rgba(255,255,255,.85),0 0 0 7px rgba(var(--ac),.22),0 18px 34px -12px rgba(var(--ac),.45)}
.dch .compose{position:absolute;z-index:5;left:50%;top:426px;pointer-events:none}
.dch .cen{position:absolute;left:0;top:0;transform:translateX(-50%);width:max-content}
.dch .cbox{display:flex;align-items:center;gap:8px;height:30px;padding:0 13px 0 5px;border-radius:999px;background:rgba(255,255,255,.96);border:1px solid rgba(19,26,21,.08);box-shadow:0 14px 30px -14px rgba(30,40,35,.32);font-size:13px;white-space:nowrap;transform:scale(0);transform-origin:50% 0}
.dch .cbox .lab{height:20px;padding:0 8px;border-radius:999px;background:var(--tint);color:var(--route2);font:500 11px/20px var(--font-mono),ui-monospace,monospace}
.dch .caret{width:1.5px;height:14px;margin-left:-6px;background:var(--route);animation:dch-blink 1s steps(1) infinite}
@keyframes dch-blink{50%{opacity:0}}
.dch .crowd{position:absolute;z-index:2;left:0;right:0;top:450px;height:330px;pointer-events:none}
.dch .pw{position:absolute;left:0}
.dch .pe{width:100%;height:100%;will-change:transform;transform-origin:50% 88%}
.dch .hp{position:relative;width:100%;height:100%}
.dch .pw img{display:block;width:100%;height:100%;transition:filter .45s,transform .5s cubic-bezier(.3,1.6,.5,1)}
.dch .ok{position:absolute;left:64%;top:8%;width:24px;height:24px;border-radius:50%;background:var(--route);box-shadow:0 0 0 2.5px #fff,0 6px 12px -4px rgba(var(--ac),.6);display:grid;place-items:center;transform:scale(0);transition:transform .45s cubic-bezier(.3,1.7,.5,1)}
.dch .ok svg{width:13px;height:13px}
.dch .pw.done .ok{transform:scale(1)}
.dch .tip{position:absolute;z-index:4;left:0;top:0;pointer-events:none;will-change:transform}
.dch .tip .cen{top:auto;bottom:0}
.dch .tbox{position:relative;display:flex;align-items:center;gap:8px;height:36px;padding:0 13px 0 7px;border-radius:12px;background:var(--panel);border:1px solid rgba(19,26,21,.08);box-shadow:0 18px 40px -16px rgba(30,40,35,.36),0 2px 6px -2px rgba(30,40,35,.1);font-size:13px;font-weight:600;white-space:nowrap;transform:scale(0);transform-origin:50% 100%;max-width:calc(100vw - 24px)}
.dch .tbox::after{content:"";position:absolute;left:50%;bottom:-5px;width:9px;height:9px;margin-left:-5px;background:var(--panel);border-right:1px solid rgba(19,26,21,.08);border-bottom:1px solid rgba(19,26,21,.08);transform:rotate(45deg)}
.dch .tbox.reply{font-weight:500}
.dch .tg{display:inline-flex;align-items:center;height:22px;padding:0 7px;border-radius:6px;font-size:12px;font-weight:500;flex-shrink:0}
.dch .tg.caution{color:#7a5a12;background:#fbf3db}
.dch .tg.route{color:#1d7347;background:#eaf4ee}
.dch .tg.plain{color:#4b4a47;background:#f2f4f3}
@media (max-width:768px){.dch .bg{background:radial-gradient(78% 54% at 18% 82%,rgba(181,217,140,.22),transparent),radial-gradient(72% 52% at 84% 76%,rgba(140,197,166,.20),transparent),#fff}.dch .bg i{display:none;animation:none;filter:none}.dch .pw img{transition:none}}
@media (max-width:640px){.dch{height:max(640px,calc(100svh - 64px))}.dch .hero{padding:18px 14px 0}.dch h1{margin-top:10px;font-size:clamp(30px,8vw,40px)}.dch .lead{margin-top:12px;font-size:14.5px;line-height:1.5;max-width:340px}.dch .ctas{margin-top:16px;gap:8px}.dch .hbtn{height:40px;padding:0 14px;font-size:13px;border-radius:10px}.dch .beacon{top:auto;bottom:296px;width:50px;height:50px;margin-left:-25px}.dch .compose{top:auto;bottom:258px}.dch .crowd{top:auto;bottom:0;height:248px}.dch .tbox{font-size:12px;height:32px;padding:0 10px 0 6px;overflow:hidden;text-overflow:ellipsis}}
@media (prefers-reduced-motion:reduce){.dch *{animation:none!important;transition:none!important}}
`;
interface PeepEntity {
  el: HTMLDivElement;
  pe: HTMLElement;
  hp: HTMLElement;
  img: HTMLImageElement;
  t: number;
  depth: number;
  w: number;
  h: number;
  dir: number;
  speed: number;
  x: number;
  v: number;
  state: "walk" | "locked" | "read";
  reached: boolean;
  ph: number;
  f: number;
  bob: number;
  px: number;
}
interface ReachSlot {
  tip: HTMLDivElement;
  box: HTMLDivElement;
  p: PeepEntity | null;
  d?: SignalItem;
  t0: number;
  st: number;
  ly: number;
  hx: number;
  ty: number;
}
export function DomiCrowdHero({ primaryHref = "/auth" }: { primaryHref?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const $ = (s: string) => root.querySelector(s) as HTMLElement;
    const frozen = !!navigator.webdriver || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const A = frozen ? null : animate;
    let seed = frozen ? 11 : (Math.random() * 1e9) | 0;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const isMobile = root.clientWidth <= 768 || matchMedia("(hover: none)").matches;
    const fx = $(".fx") as HTMLCanvasElement;
    const rawCtx = fx.getContext("2d");
    if (!rawCtx) return;
    const g: CanvasRenderingContext2D = rawCtx;
    const dpr = isMobile ? 1 : Math.min(devicePixelRatio || 1, 2);
    let W = root.clientWidth;
    let H = root.clientHeight;
    let BY = W <= 640 ? Math.max(300, H - 321) : 385;
    let TOP = W <= 640 ? Math.max(340, H - 248) : 450;
    let BH = W <= 640 ? 248 : 330;
    const beaconEl = root.querySelector(".beacon") as HTMLElement | null;
    const crowdEl = root.querySelector(".crowd") as HTMLElement | null;
    const size = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      fx.width = W * dpr;
      fx.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (beaconEl) {
        BY = beaconEl.offsetTop + beaconEl.offsetHeight / 2;
      } else {
        BY = W <= 640 ? Math.max(300, H - 321) : 385;
      }
      if (crowdEl) {
        TOP = crowdEl.offsetTop;
        BH = crowdEl.offsetHeight || (W <= 640 ? 248 : 330);
      } else {
        TOP = W <= 640 ? Math.max(340, H - 248) : 450;
        BH = W <= 640 ? 248 : 330;
      }
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(root);
    const AC = "29,115,71";
    const COL = `rgb(${AC})`;
    const al = (o: number) => `rgba(${AC},${o})`;
    const crowd = $(".crowd");
    const P: PeepEntity[] = [];
    crowd.innerHTML = "";
    const fade = (p: PeepEntity) =>
      isMobile
        ? ""
        : `blur(${Math.max(0, (74 - p.t) * 0.045).toFixed(2)}px) contrast(${(0.36 + 0.3 * p.depth).toFixed(2)}) brightness(${(1 / (0.68 + 0.15 * p.depth)).toFixed(2)})`;
    const fadeOpacity = (p: PeepEntity) => (isMobile ? (0.42 + 0.58 * p.depth).toFixed(2) : "1");
    function place(p: PeepEntity, anywhere: boolean) {
      p.t = 31 + rnd() * 54;
      p.depth = (p.t - 31) / 54;
      p.w = 132 + (p.t - 31.8) * 2.3;
      p.h = p.w * 1.35;
      p.dir = rnd() < 0.5 ? 1 : -1;
      p.speed = 108 / (12 + rnd() * 26);
      p.x = anywhere ? -4 + rnd() * 108 : p.dir > 0 ? -10 : 110;
      p.v = 1;
      p.state = "walk";
      p.reached = false;
      p.ph = rnd() * 6.283;
      p.f = 1.5 + p.speed * 0.22;
      p.bob = 0;
      p.px = (p.x / 100) * W;
      p.el.className = "pw";
      p.el.style.cssText = `top:${p.t.toFixed(2)}%;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px;z-index:${p.t | 0}`;
      p.img.src = PEEPS[(rnd() * PEEPS.length) | 0];
      p.img.style.filter = fade(p);
      p.img.style.opacity = fadeOpacity(p);
      p.img.style.transform = `scaleX(${p.dir})`;
    }
    const peepCount = isMobile ? 14 : 36;
    for (let i = 0; i < peepCount; i++) {
      const el = document.createElement("div");
      el.innerHTML =
        '<div class="pe"><div class="hp"><img alt="Interview candidate portrait" draggable="false" decoding="async"><i class="ok"><svg viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></i></div></div>';
      crowd.appendChild(el);
      const pe = el.firstChild as HTMLElement;
      const hp = pe.firstChild as HTMLElement;
      const img = el.querySelector("img") as HTMLImageElement;
      const p: PeepEntity = {
        el,
        pe,
        hp,
        img,
        t: 40,
        depth: 0.2,
        w: 140,
        h: 189,
        dir: 1,
        speed: 4,
        x: 0,
        v: 1,
        state: "walk",
        reached: false,
        ph: 0,
        f: 2,
        bob: 0,
        px: 0,
      };
      place(p, true);
      P.push(p);
    }
    const head = (p: PeepEntity) => [p.px, TOP + (BH * p.t) / 100 - p.h / 2 + p.h * 0.3 + p.bob];
    const S: ReachSlot[] = [0, 1, 2].map(() => {
      const tip = document.createElement("div");
      tip.className = "tip";
      tip.innerHTML = '<div class="cen"><div class="tbox"></div></div>';
      root.appendChild(tip);
      return {
        tip,
        box: tip.querySelector(".tbox") as HTMLDivElement,
        p: null,
        t0: 0,
        st: 0,
        ly: 0,
        hx: 0,
        ty: 0,
      };
    });
    const btile = $(".btile");
    const cbox = $(".cbox");
    const clab = $(".cbox .lab");
    const ctxt = $(".cbox .txt");
    let comp: { d: SignalItem; t0: number; n: number } | null = null;
    const pop = (el: HTMLElement, on: boolean) => {
      if (A) {
        A(
          el,
          { scale: on ? [0, 1] : [1, 0], opacity: on ? [0, 1] : [1, 0] },
          on ? { type: "spring", stiffness: 420, damping: 22 } : { duration: 0.2 }
        );
      } else {
        el.style.transform = `scale(${on ? 1 : 0})`;
        el.style.opacity = on ? "1" : "0";
      }
    };
    const flip = (s: ReachSlot) => {
      const d = s.d;
      if (!d) return;
      const set = () => {
        s.box.className = "tbox reply";
        s.box.innerHTML = `<span class="tg ${d.rc}">${d.rtag}</span>“${d.reply}”`;
      };
      if (A) {
        A(s.box, { rotateX: [0, 90] }, { duration: 0.14, ease: "easeIn" }).then(() => {
          set();
          A(s.box, { rotateX: [-90, 0] }, { type: "spring", stiffness: 480, damping: 20 });
        });
      } else {
        set();
      }
    };
    const hop = (p: PeepEntity) => {
      if (A) A(p.hp, { y: [0, -24, 0], scale: [1, 1.06, 1] }, { duration: 0.6, ease: [0.3, 0, 0.3, 1] });
    };
    const bump = (k: number) => {
      if (A) A(btile, { scale: [1, k, 1] }, { duration: 0.45, ease: [0.3, 0, 0.2, 1] });
    };
    const hit = (c: string) => {
      if (frozen) return;
      const e = $("." + c);
      e.classList.remove("hit");
      void e.offsetWidth;
      e.classList.add("hit");
    };
    let side = 1;
    let di = 0;
    let nextAt = 0.6;
    function pick() {
      const act = S.filter((s) => s.p).map((s) => s.p!.px);
      const cx = W / 2;
      const ok = (p: PeepEntity) => {
        if (p.state !== "walk" || p.reached || p.t < 47) return false;
        const f = p.px + ((p.dir * p.speed) / 100) * W * 2.4;
        return (
          p.px > W * 0.13 &&
          p.px < W * 0.87 &&
          f > W * 0.1 &&
          f < W * 0.9 &&
          Math.abs(p.px - cx) > (W <= 640 ? 64 : 100) &&
          act.every((a) => Math.abs(a - p.px) > (W <= 640 ? 200 : 340))
        );
      };
      let c = P.filter(ok);
      const pref = c.filter((p) => (p.px - cx) * side > 0);
      if (pref.length) c = pref;
      if (!c.length) return null;
      side = -side;
      return c[(rnd() * c.length) | 0];
    }
    function start(now: number) {
      const s = S.find((slot) => !slot.p);
      if (!s) {
        nextAt = now + 0.2;
        return;
      }
      const p = pick();
      if (!p) {
        nextAt = now + 0.3;
        return;
      }
      s.p = p;
      s.d = INTERVIEW_SIGNALS[di++ % INTERVIEW_SIGNALS.length];
      s.t0 = now;
      s.st = 0;
      s.ly = 0;
      nextAt = now + 2.4;
      p.state = "locked";
      p.el.style.zIndex = "200";
      p.img.style.filter = "none";
      p.img.style.transform = `scaleX(${p.dir}) scale(1.07)`;
    }
    const bubbleIcon = (x: number, y: number, rot: number, sc: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(sc, sc);
      g.globalAlpha = 1;
      g.setLineDash([]);
      g.shadowColor = al(0.55);
      g.shadowBlur = isMobile ? 0 : 16;
      g.fillStyle = "#fff";
      g.strokeStyle = COL;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      g.roundRect(-14, -10, 28, 20, 6);
      g.fill();
      g.shadowBlur = 0;
      g.stroke();
      g.beginPath();
      g.moveTo(-7, -2);
      g.lineTo(7, -2);
      g.moveTo(-7, 3);
      g.lineTo(4, 3);
      g.stroke();
      g.restore();
    };
    function drawReach(s: ReachSlot, a: number, now: number, hx: number, hy: number) {
      const p = s.p!;
      const P0 = [W / 2, BY];
      const P1 = [(P0[0] + hx) / 2, Math.min(BY, hy) - (24 + Math.abs(hx - P0[0]) * 0.07)];
      const B = (u: number) => {
        const v = 1 - u;
        return [v * v * P0[0] + 2 * v * u * P1[0] + u * u * hx, v * v * P0[1] + 2 * v * u * P1[1] + u * u * hy];
      };
      const seg = (u0: number, u1: number, n: number) => {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const q = B(u0 + ((u1 - u0) * i) / n);
          if (i) g.lineTo(q[0], q[1]);
          else g.moveTo(q[0], q[1]);
        }
        g.stroke();
      };
      g.strokeStyle = COL;
      g.lineCap = "round";
      if (a < 3.75) {
        const R = p.w * 0.27;
        const k = Math.min(1, a / 0.5);
        const e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.translate(hx, hy);
        g.rotate(now * 1.2);
        g.globalAlpha = 0.9 * k;
        g.lineWidth = 2;
        g.setLineDash([R * 0.5, R * 0.285]);
        g.beginPath();
        g.arc(0, 0, R * (2.2 - 1.2 * e), 0, 6.2832);
        g.stroke();
        g.restore();
      }
      if (a < 6.2) {
        g.save();
        g.lineWidth = 1.2;
        if (a < 3.75) {
          g.globalAlpha = 0.55;
          g.setLineDash([3, 6]);
          g.lineDashOffset = -now * 24;
          seg(0, Math.min(1, a / 0.6), 28);
        } else {
          g.globalAlpha = 0.35 * Math.min(1, (6.2 - a) / 0.4);
          seg(0, 1, 28);
        }
        g.restore();
      }
      if (a >= 2.9 && a < 3.75) {
        const u = ease((a - 2.9) / 0.85);
        g.save();
        g.shadowColor = al(0.8);
        g.shadowBlur = isMobile ? 0 : 14;
        for (let i = 0; i < 14; i++) {
          const u1 = u - (0.46 * i) / 14;
          const u0 = u - (0.46 * (i + 1)) / 14;
          if (u1 <= 0) break;
          const f = 1 - i / 14;
          g.globalAlpha = f * 0.22;
          g.lineWidth = 16 * f;
          seg(Math.max(0, u0), u1, 3);
          g.globalAlpha = f * 0.95;
          g.lineWidth = 6 * f + 1;
          seg(Math.max(0, u0), u1, 3);
        }
        g.restore();
        const q = B(u);
        const q2 = B(Math.min(1, u + 0.02));
        const dx = q2[0] - q[0];
        bubbleIcon(
          q[0],
          q[1],
          Math.atan2(q2[1] - q[1], Math.abs(dx) || 1e-6) * (dx >= 0 ? 1 : -1) * 0.6,
          Math.min(1, (a - 2.9) / 0.15)
        );
      }
      if (a >= 3.75 && a < 4.4) {
        const k = (a - 3.75) / 0.65;
        const e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.globalAlpha = 1 - k;
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(hx, hy, p.w * 0.2 + e * p.w * 0.32, 0, 6.2832);
        g.stroke();
        g.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const an = (i / 10) * 6.2832 + s.t0;
          const r0 = p.w * 0.3 + e * p.w * 0.22;
          const r1 = r0 + 12 * (1 - k);
          g.beginPath();
          g.moveTo(hx + Math.cos(an) * r0, hy + Math.sin(an) * r0);
          g.lineTo(hx + Math.cos(an) * r1, hy + Math.sin(an) * r1);
          g.stroke();
        }
        g.restore();
      }
      if (a >= 5.3 && a < 6) {
        const u = 1 - ease((a - 5.3) / 0.7);
        g.save();
        for (let i = 0; i < 8; i++) {
          const u0 = u + (0.22 * i) / 8;
          const u1 = u + (0.22 * (i + 1)) / 8;
          if (u0 >= 1) break;
          g.globalAlpha = (1 - i / 8) * 0.7;
          g.lineWidth = 3 * (1 - i / 10);
          seg(u0, Math.min(1, u1), 3);
        }
        const q = B(u);
        g.globalAlpha = 1;
        g.shadowColor = al(0.8);
        g.shadowBlur = isMobile ? 0 : 12;
        g.fillStyle = COL;
        g.beginPath();
        g.arc(q[0], q[1], 6, 0, 6.2832);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(q[0], q[1], 2.4, 0, 6.2832);
        g.fill();
        g.restore();
      }
    }
    let mx = 0;
    let tmx = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || W <= 640) return;
      tmx = (e.clientX - root.getBoundingClientRect().left) / W - 0.5;
    };
    addEventListener("pointermove", onMove);
    function tick(now: number, dt: number, draw: boolean) {
      mx += (tmx - mx) * Math.min(1, dt * 4);
      for (const p of P) {
        const tv = p.state === "walk" ? 1 : p.state === "locked" ? 0.45 : 0;
        p.v += (tv - p.v) * Math.min(1, dt * 5);
        p.x += p.dir * p.speed * p.v * dt;
        if ((p.x > 111 || p.x < -11) && p.state === "walk") place(p, false);
        const s = Math.sin(now * Math.PI * p.f + p.ph);
        p.bob = -Math.abs(s) * (1.5 + 2.5 * p.depth) * p.v;
        p.px = (p.x / 100) * W - mx * p.depth * W * 0.02;
        if (draw) {
          p.pe.style.transform = `translate3d(${(p.px - p.w / 2).toFixed(1)}px,${(-p.h / 2 + p.bob).toFixed(1)}px,0) rotate(${(s * 0.7 * p.v).toFixed(2)}deg)`;
        }
      }
      if (now >= nextAt) start(now);
      if (draw) g!.clearRect(0, 0, W, H);
      for (const s of S) {
        if (!s.p || !s.d) continue;
        const a = now - s.t0;
        const p = s.p;
        const d = s.d;
        if (s.st < 1 && a >= 0.9) {
          s.st = 1;
          s.box.className = "tbox";
          s.box.innerHTML = `<span class="tg ${d.tc}">${d.tag}</span>${d.signal}`;
          pop(s.box, true);
        }
        if (s.st < 2 && a >= 1.8) {
          s.st = 2;
          comp = { d, t0: now, n: -1 };
          clab.textContent = d.lab;
          ctxt.textContent = "";
          pop(cbox, true);
        }
        if (s.st < 3 && a >= 2.9) {
          s.st = 3;
          if (comp && comp.d === d) {
            pop(cbox, false);
            comp = null;
          }
          bump(1.16);
          hit("p1");
        }
        if (s.st < 4 && a >= 3.75) {
          s.st = 4;
          p.state = "read";
          p.reached = true;
          p.img.style.filter = isMobile ? "" : `drop-shadow(0 0 14px ${al(0.6)})`;
          p.img.style.opacity = "1";
          hop(p);
        }
        if (s.st < 5 && a >= 4.45) {
          s.st = 5;
          flip(s);
          hit("p2");
        }
        if (s.st < 6 && a >= 6) {
          s.st = 6;
          bump(1.1);
          p.el.classList.add("done");
        }
        if (s.st < 7 && a >= 6.7) {
          s.st = 7;
          pop(s.box, false);
          p.state = "walk";
          p.el.style.zIndex = String(p.t | 0);
          p.img.style.transform = `scaleX(${p.dir})`;
          p.img.style.filter = isMobile ? "" : `drop-shadow(0 0 8px ${al(0.45)})`;
          p.img.style.opacity = "1";
        }
        if (a >= 7.1) {
          s.p = null;
          continue;
        }
        if (draw) {
          const [hx, hy] = head(p);
          s.hx = hx;
          s.ty = hy - p.h * 0.21 - 14;
          let lift = 0;
          for (const o of S) {
            if (o !== s && o.p && o.t0 < s.t0 && Math.abs(o.hx - hx) < 340 && Math.abs(o.ty - s.ty) < 46) {
              lift = -46;
            }
          }
          s.ly += (lift - s.ly) * Math.min(1, dt * 8);
          const tipX = W <= 640 ? Math.max(108, Math.min(W - 108, hx)) : hx;
          s.tip.style.transform = `translate(${tipX.toFixed(1)}px,${(s.ty + s.ly).toFixed(1)}px)`;
          drawReach(s, a, now, hx, hy);
        }
      }
      if (comp) {
        const L = comp.d.line;
        const n = Math.ceil(Math.min(1, (now - comp.t0) / 0.8) * L.length);
        if (n !== comp.n) {
          comp.n = n;
          ctxt.textContent = L.slice(0, n);
        }
      }
    }
    let raf = 0;
    let inView = true;
    let pageVisible = typeof document !== "undefined" ? !document.hidden : true;
    let io: IntersectionObserver | null = null;
    let onVis: (() => void) | null = null;
    if (frozen) {
      let i = 0;
      for (; i < 1500; i++) {
        tick(i / 60, 1 / 60, false);
        if (
          i > 420 &&
          S.filter((s) => s.p).length > 1 &&
          S.some((s) => s.p && i / 60 - s.t0 > 3.32 && i / 60 - s.t0 < 3.4)
        ) {
          break;
        }
      }
      tick(i / 60, 0, true);
      $(".p1").classList.add("lit");
    } else {
      animate(
        root.querySelectorAll("h1 .w"),
        isMobile ? { opacity: [0, 1], y: [14, 0] } : { opacity: [0, 1], y: [24, 0], filter: ["blur(8px)", "blur(0px)"] },
        { duration: isMobile ? 0.5 : 0.85, ease: [0.2, 0.7, 0.2, 1], delay: stagger(isMobile ? 0.04 : 0.07) }
      );
      animate(
        root.querySelectorAll(".kick,.lead,.ctas"),
        { opacity: [0, 1], y: [14, 0] },
        { duration: isMobile ? 0.45 : 0.75, ease: [0.2, 0.7, 0.2, 1], delay: stagger(0.08, { startDelay: 0.15 }) }
      );
      animate(btile, { scale: [0, 1] }, { type: "spring", stiffness: 300, damping: 16, delay: 0.4 });
      animate(crowd, { opacity: [0, 1] }, { duration: 0.6 });
      let last = performance.now();
      let now = 0;
      const loop = (ms: number) => {
        if (!inView || !pageVisible) {
          raf = 0;
          return;
        }
        const dt = Math.min(0.25, Math.max(0, (ms - last) / 1000));
        last = ms;
        now += dt;
        tick(now, dt, true);
        raf = requestAnimationFrame(loop);
      };
      const syncRun = () => {
        if (inView && pageVisible && !raf) {
          last = performance.now();
          raf = requestAnimationFrame(loop);
        } else if ((!inView || !pageVisible) && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      };
      if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver(
          (entries) => {
            inView = entries.some((entry) => entry.isIntersecting);
            syncRun();
          },
          { threshold: 0.01 }
        );
        io.observe(root);
      }
      onVis = () => {
        pageVisible = !document.hidden;
        syncRun();
      };
      document.addEventListener("visibilitychange", onVis);
      syncRun();
    }
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      if (onVis) document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      S.forEach((s) => s.tip.remove());
      crowd.innerHTML = "";
    };
  }, []);
  return (
    <div ref={ref} className="dch w-full">
      <style>{HERO_CSS}</style>
      <div className="bg" aria-hidden="true">
        <i className="b1" />
        <i className="b2" />
        <i className="b3" />
        <i className="b4" />
        <div className="dome" />
      </div>
      <div className="hero">
        <span className="kick">
          <i />
          For Students &amp; Enterprise Hiring
        </span>
        <h1>
          <span className="ph p1">
            <span className="w">Mock</span> <span className="w">interviews</span>
          </span>{" "}
          <span className="w">that</span>{" "}
          <span className="ph p2">
            <em>
              <span className="w">get</span> <span className="w">you</span> <span className="w">hired.</span>
            </em>
          </span>
        </h1>
        <p className="lead">
          Practice real 1-on-1 spoken interviews tailored to your resume, or screen candidates effortlessly with verified hiring reports.
        </p>
        <div className="ctas">
          <PublicCtaLink
            authHref="/dashboard"
            guestHref={primaryHref}
            authLabel="Open workspace"
            guestLabel="Start practicing free"
            className="hbtn pri"
          />
          <Link href="/for-enterprise" prefetch className="hbtn">
            For Enterprise →
          </Link>
        </div>
      </div>
      <div className="crowd" aria-hidden="true" />
      <canvas className="fx" aria-hidden="true" />
      <div className="beacon" aria-hidden="true">
        <div className="btile">
          <Image
            src="/domi-mark.webp"
            alt="domi brand mark"
            width={40}
            height={40}
            priority
            className="h-9 w-9 object-contain select-none"
          />
        </div>
      </div>
      <div className="compose" aria-hidden="true">
        <div className="cen">
          <div className="cbox">
            <span className="lab" />
            <span className="txt" />
            <i className="caret" />
          </div>
        </div>
      </div>
    </div>
  );
}
