'use client';

import React, {useEffect, useRef, useState} from 'react';
import Lenis from 'lenis';

const HERO_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_061330_6f7ef758-7bc7-48b9-a65e-31c47deb6927.mp4';
const HERO_POSTER_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261205_061154_818fb339-eea3-4c90-abc3-5274eb8ef6c2.png&w=1080&q=85';
const ICON_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_061337_fd48b3f8-6b0c-40d8-91f0-27bb47dada0f.mp4';

const LOOP_END = 4.0;
const LOOP_CROSSFADE = 0.2;
const LOOP_RATE = 1.04;

const TITLE_STEPS = [13, 63, 69, 66, 57, 47, 40, 32, 26, 22, 17, 13, 10, 7, 5, 3, 1];
const CARD_STEPS = [87, 71, 61, 51, 42, 34, 28, 21, 17, 13, 9, 6, 5, 2, 1];

function buildTitleKeyframes() {
  const frames: Keyframe[] = [];
  let sum = 0;
  frames.push({transform: 'translateX(calc(-491 * var(--u)))'});
  for (const step of TITLE_STEPS) {
    sum += step;
    frames.push({transform: `translateX(calc(${-491 + sum} * var(--u)))`});
  }
  return frames;
}

function buildCardKeyframes(distance: number) {
  const total = 448;
  const frames: Keyframe[] = [];
  let sum = 0;
  frames.push({transform: `translateY(calc(${distance} * var(--u)))`});
  for (const step of CARD_STEPS) {
    sum += step;
    const offset = distance * (1 - sum / total);
    frames.push({transform: `translateY(calc(${offset.toFixed(4)} * var(--u)))`});
  }
  return frames;
}

class LoopPair {
  videoA: HTMLVideoElement;
  videoB: HTMLVideoElement;
  active: HTMLVideoElement;
  idle: HTMLVideoElement;
  fading = false;
  w = 0;
  onRender?: (active: HTMLVideoElement, idle: HTMLVideoElement, w: number) => void;

  constructor(
    videoA: HTMLVideoElement,
    videoB: HTMLVideoElement,
    onRender?: (active: HTMLVideoElement, idle: HTMLVideoElement, w: number) => void
  ) {
    this.videoA = videoA;
    this.videoB = videoB;
    this.active = videoA;
    this.idle = videoB;
    this.onRender = onRender;

    for (const v of [videoA, videoB]) {
      v.muted = true;
      v.playsInline = true;
      v.playbackRate = LOOP_RATE;
      v.addEventListener('loadedmetadata', () => {
        v.playbackRate = LOOP_RATE;
      });
    }
  }

  start(reducedMotion: boolean) {
    this.active = this.videoA;
    this.idle = this.videoB;
    this.fading = false;
    this.w = 0;
    try {
      this.videoA.currentTime = 0;
      this.videoB.currentTime = 0;
    } catch {
      // Ignore before metadata
    }
    if (reducedMotion) {
      this.videoA.pause();
      this.videoB.pause();
      this.onRender?.(this.active, this.idle, 0);
      return;
    }
    this.videoA.playbackRate = LOOP_RATE;
    this.videoA.play().catch(() => {});
    this.onRender?.(this.active, this.idle, 0);
  }

  tick() {
    if (!this.fading) {
      if (this.active.paused && !this.active.ended) {
        this.active.playbackRate = LOOP_RATE;
        this.active.play().catch(() => {});
      }
      if (this.active.currentTime >= LOOP_END || this.active.ended) {
        this.idle.currentTime = 0;
        this.idle.playbackRate = LOOP_RATE;
        this.idle.play().catch(() => {});
        this.fading = true;
        this.w = 0;
      }
    }

    if (this.fading) {
      this.w = Math.max(0, Math.min(1, this.idle.currentTime / LOOP_CROSSFADE));
      if (this.idle.currentTime >= LOOP_CROSSFADE || this.active.ended) {
        this.active.pause();
        this.active.currentTime = 0;
        const prevActive = this.active;
        this.active = this.idle;
        this.idle = prevActive;
        this.fading = false;
        this.w = 0;
      }
    }

    this.onRender?.(this.active, this.idle, this.w);
  }

  seekPhase(p: number) {
    const ph = ((p % LOOP_END) + LOOP_END) % LOOP_END;
    const isFirstPass = p < LOOP_END;
    this.videoA.pause();
    this.videoB.pause();
    this.active = this.videoA;
    this.idle = this.videoB;
    if (!isFirstPass && ph < LOOP_CROSSFADE) {
      this.fading = true;
      this.w = Math.max(0, Math.min(1, ph / LOOP_CROSSFADE));
      this.videoA.currentTime = LOOP_END + ph;
      this.videoB.currentTime = ph;
    } else {
      this.fading = false;
      this.w = 0;
      this.videoA.currentTime = ph;
    }
    this.onRender?.(this.active, this.idle, this.w);
  }
}

interface IconWebGLSlot {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  texA: WebGLTexture;
  texB: WebGLTexture;
  uTexA: WebGLUniformLocation | null;
  uTexB: WebGLUniformLocation | null;
  uW: WebGLUniformLocation | null;
  uCrop: WebGLUniformLocation | null;
  cropX: number;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2((a_pos.x + 1.0) * 0.5, (1.0 - a_pos.y) * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_texA;
uniform sampler2D u_texB;
uniform float u_w;
uniform vec4 u_crop;
void main() {
  vec2 t = u_crop.xy + v_uv * u_crop.zw;
  vec3 cA = texture2D(u_texA, t).rgb;
  vec3 cB = texture2D(u_texB, t).rgb;
  vec3 c = mix(cA, cB, u_w);
  vec3 bg = vec3(0.059, 0.045, 0.118);
  float a = smoothstep(0.03, 0.15, distance(c, bg));
  vec3 f = a > 0.0001 ? clamp((c - bg * (1.0 - a)) / a, 0.0, 1.0) : vec3(0.0);
  gl_FragColor = vec4(f * a, a);
}
`;

function createShader(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createVideoTexture(gl: WebGLRenderingContext) {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function initIconSlot(canvas: HTMLCanvasElement, cropX: number): IconWebGLSlot | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;

  const vs = createShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = createShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const texA = createVideoTexture(gl);
  const texB = createVideoTexture(gl);
  if (!texA || !texB) return null;

  return {
    canvas,
    gl,
    texA,
    texB,
    uTexA: gl.getUniformLocation(prog, 'u_texA'),
    uTexB: gl.getUniformLocation(prog, 'u_texB'),
    uW: gl.getUniformLocation(prog, 'u_w'),
    uCrop: gl.getUniformLocation(prog, 'u_crop'),
    cropX,
  };
}

function ArrowSvg({strokeColor}: {strokeColor: string}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={strokeColor}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}

function LayersSvg() {
  return (
    <svg className="layers-icon" viewBox="0 0 75 80" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="nw-slab-butter" x1="2" y1="44" x2="73" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbf3b8" />
          <stop offset="100%" stopColor="#efdc84" />
        </linearGradient>
        <linearGradient id="nw-slab-indigo" x1="2" y1="28" x2="73" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8c87ec" />
          <stop offset="100%" stopColor="#6b66d4" />
        </linearGradient>
        <linearGradient id="nw-slab-lilac" x1="2" y1="8" x2="73" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c4c1fb" />
          <stop offset="100%" stopColor="#9e99f0" />
        </linearGradient>
      </defs>
      {/* Bottom slab (butter) */}
      <path d="M2 58L37.5 72L73 58V63L37.5 77L2 63Z" fill="#e2cd6c" />
      <polygon points="37.5,44 73,58 37.5,72 2,58" fill="url(#nw-slab-butter)" />
      {/* Middle slab (indigo, y - 16) */}
      <path d="M2 42L37.5 56L73 42V47L37.5 61L2 47Z" fill="#5b56c2" />
      <polygon points="37.5,28 73,42 37.5,56 2,42" fill="url(#nw-slab-indigo)" />
      {/* Top slab (lilac, y - 36) */}
      <path d="M2 22L37.5 36L73 22V27L37.5 41L2 27Z" fill="#8a85e6" />
      <polygon points="37.5,8 73,22 37.5,36 2,22" fill="url(#nw-slab-lilac)" />
    </svg>
  );
}

function PartnerMark({id}: {id: string}) {
  switch (id) {
    case 'zenith':
      return (
        <svg className="partner-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path d="M18 4L6 23h9l-3 17 15-21h-9V4z" fill="#eceaf4" />
          <path d="M33 8L22 25h8l-2.5 14L40 20h-8l1-12z" fill="#eceaf4" opacity=".75" />
        </svg>
      );
    case 'vexora':
      return (
        <svg className="partner-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M33.3 10.7A16 16 0 1 0 33.3 33.3"
            stroke="#eceaf4"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M27.7 16.3A8 8 0 1 0 27.7 27.7"
            stroke="#eceaf4"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'solstice':
      return (
        <svg className="partner-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <rect x="17" y="17" width="10" height="10" fill="#eceaf4" />
          <circle cx="22" cy="11" r="8" fill="#eceaf4" />
          <circle cx="33" cy="22" r="8" fill="#eceaf4" />
          <circle cx="22" cy="33" r="8" fill="#eceaf4" />
          <circle cx="11" cy="22" r="8" fill="#eceaf4" />
        </svg>
      );
    case 'cortrex':
      return (
        <svg className="partner-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path d="M22 5L40 39H30L22 23L14 39H4L22 5Z" fill="#eceaf4" />
          <polygon points="22,24 29,39 15,39" fill="#eceaf4" opacity=".7" />
        </svg>
      );
    case 'omnic':
    default:
      return (
        <svg className="partner-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <polygon
            points="22,6 35.86,14 35.86,30 22,38 8.14,30 8.14,14"
            stroke="#eceaf4"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="22" r="5" fill="#eceaf4" />
        </svg>
      );
  }
}

const PARTNERS = [
  {id: 'zenith', name: 'zenith'},
  {id: 'vexora', name: 'vexora'},
  {id: 'solstice', name: 'solstice'},
  {id: 'cortrex', name: 'cortrex'},
  {id: 'omnic', name: 'omnic'},
];

const SERVICES = [
  {
    num: '/01',
    titleLine1: 'Always-on watch',
    titleLine2: '',
    twoLine: false,
    desc: 'We detect and respond to threats before they become incidents.',
    cropX: 109,
    canvasClass: 'icon-canvas--1',
  },
  {
    num: '/02',
    titleLine1: 'Compliance',
    titleLine2: 'on autopilot',
    twoLine: true,
    desc: 'Audit-ready controls and evidence, kept current without the busywork.',
    cropX: 690,
    canvasClass: 'icon-canvas--2',
  },
  {
    num: '/03',
    titleLine1: 'Steady pen testing',
    titleLine2: '',
    twoLine: false,
    desc: 'Regular, realistic attack tests that find the gaps before anyone else does.',
    cropX: 1280,
    canvasClass: 'icon-canvas--3',
  },
];

export default function NightwardPage() {
  const [crazyMode, setCrazyMode] = useState(true);
  const [activeCard, setActiveCard] = useState<number | null>(null);
  const [lang, setLang] = useState<'English' | 'Français' | 'Deutsch'>('English');
  const [langOpen, setLangOpen] = useState(false);

  const heroVideoARef = useRef<HTMLVideoElement | null>(null);
  const heroVideoBRef = useRef<HTMLVideoElement | null>(null);
  const iconFeedARef = useRef<HTMLVideoElement | null>(null);
  const iconFeedBRef = useRef<HTMLVideoElement | null>(null);

  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);

  const partnersPanelRef = useRef<HTMLElement | null>(null);
  const partnersHeadRef = useRef<HTMLDivElement | null>(null);
  const partnersCopyRef = useRef<HTMLParagraphElement | null>(null);
  const partnersLinkRef = useRef<HTMLAnchorElement | null>(null);

  const servicesPanelRef = useRef<HTMLElement | null>(null);
  const servicesHeadRef = useRef<HTMLDivElement | null>(null);
  const servicesCopyRef = useRef<HTMLParagraphElement | null>(null);
  const servicesLinkRef = useRef<HTMLAnchorElement | null>(null);

  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => {
    const getUnit = () => {
      const w = document.documentElement.clientWidth || window.innerWidth;
      return w <= 820 ? Math.min(w / 390, 1.5) : w / 1440;
    };

    let currentU = getUnit();
    const setUnit = () => {
      currentU = getUnit();
      document.documentElement.style.setProperty('--u', `${currentU}px`);
    };
    setUnit();
    window.addEventListener('resize', setUnit);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      document.documentElement.classList.add('anim');
    } else {
      document.documentElement.classList.remove('anim');
    }

    // Lenis 1.1.13 smooth scroll
    const lenis = reducedMotion
      ? null
      : new Lenis({
          lerp: 0.067,
          wheelMultiplier: 1,
          smoothWheel: true,
        });

    // Anchor handling
    const handleAnchorClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      if (href === '#top') {
        if (lenis) {
          lenis.scrollTo(0);
        } else {
          window.scrollTo({top: 0, behavior: 'auto'});
        }
        return;
      }
      const target = document.querySelector(href) as HTMLElement | null;
      if (!target) return;
      if (lenis) {
        lenis.scrollTo(target, {offset: -10});
      } else {
        target.scrollIntoView({behavior: 'auto'});
      }
    };
    document.addEventListener('click', handleAnchorClick);

    // Hero video LoopPair
    const heroA = heroVideoARef.current;
    const heroB = heroVideoBRef.current;
    const renderHero = (active: HTMLVideoElement, idle: HTMLVideoElement, w: number) => {
      active.style.opacity = '1';
      active.style.zIndex = '1';
      idle.style.opacity = String(w);
      idle.style.zIndex = '2';
    };
    const heroLoop = heroA && heroB ? new LoopPair(heroA, heroB, renderHero) : null;

    // WebGL icon contexts
    const iconSlots: IconWebGLSlot[] = [];
    SERVICES.forEach((svc, idx) => {
      const canvas = canvasRefs.current[idx];
      if (!canvas) return;
      const slot = initIconSlot(canvas, svc.cropX);
      if (slot) iconSlots.push(slot);
    });

    const feedA = iconFeedARef.current;
    const feedB = iconFeedBRef.current;

    const drawIcons = () => {
      if (!feedA || !feedB || !iconLoop) return;
      const active = iconLoop.active;
      const idle = iconLoop.idle;
      const w = iconLoop.w;

      if (active.readyState < 2 || active.videoWidth === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vh = window.innerHeight;

      for (const slot of iconSlots) {
        const rect = slot.canvas.getBoundingClientRect();
        if (rect.bottom < -50 || rect.top > vh + 50 || rect.width <= 0) continue;

        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (slot.canvas.width !== targetW || slot.canvas.height !== targetH) {
          slot.canvas.width = targetW;
          slot.canvas.height = targetH;
        }

        const {gl} = slot;
        gl.viewport(0, 0, targetW, targetH);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, slot.texA);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, active);
        gl.uniform1i(slot.uTexA, 0);

        const texSourceB = w > 0 && idle.readyState >= 2 ? idle : active;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, slot.texB);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texSourceB);
        gl.uniform1i(slot.uTexB, 1);

        gl.uniform1f(slot.uW, w);
        gl.uniform4f(slot.uCrop, slot.cropX / 1920, 282 / 1080, 520 / 1920, 520 / 1080);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        slot.canvas.classList.add('live');
      }
    };

    const iconLoop = feedA && feedB ? new LoopPair(feedA, feedB) : null;

    if (heroLoop) heroLoop.start(reducedMotion);
    if (iconLoop) iconLoop.start(reducedMotion);

    // Expose deterministic recording hook
    const win = window as unknown as {
      __REC?: boolean;
      __loops?: {
        hero: LoopPair | null;
        icons: LoopPair | null;
        draw: () => void;
      };
    };
    win.__loops = {
      hero: heroLoop,
      icons: iconLoop,
      draw: () => {
        if (heroLoop) renderHero(heroLoop.active, heroLoop.idle, heroLoop.w);
        drawIcons();
      },
    };

    // Reduced motion static redraw on load & scroll
    const handleReducedDraw = () => {
      if (heroLoop) renderHero(heroLoop.active, heroLoop.idle, 0);
      drawIcons();
    };
    if (reducedMotion) {
      feedA?.addEventListener('loadeddata', handleReducedDraw);
      feedA?.addEventListener('seeked', handleReducedDraw);
      window.addEventListener('scroll', handleReducedDraw, {passive: true});
    }

    // Marquee state
    let marqueeOffset = 0;
    const measureSetWidth = () => {
      const track = marqueeTrackRef.current;
      if (!track || track.children.length < 6) return 0;
      const first = track.children[0] as HTMLElement;
      const sixth = track.children[5] as HTMLElement;
      return sixth.offsetLeft - first.offsetLeft;
    };

    // Entrance animations & triggers
    let partnersTriggered = false;
    let servicesDesktopTriggered = false;
    const cardTriggered = [false, false, false];
    let servicesTitleMobileTriggered = false;
    const timeouts: number[] = [];

    const runTitleReveal = (
      head: HTMLElement | null,
      copy: HTMLElement | null,
      link: HTMLElement | null
    ) => {
      if (!head) return;
      head.classList.add('in');
      head.animate(buildTitleKeyframes(), {
        duration: 530,
        easing: 'linear',
        fill: 'backwards',
      });
      if (copy) {
        copy.animate([{opacity: 0}, {opacity: 1}], {
          duration: 650,
          delay: 330,
          easing: 'linear',
          fill: 'both',
        });
      }
      if (link) {
        link.animate([{opacity: 0}, {opacity: 1}], {
          duration: 650,
          delay: 450,
          easing: 'linear',
          fill: 'both',
        });
      }
    };

    const runCardRise = (card: HTMLElement | null, distance: number) => {
      if (!card) return;
      card.classList.add('in');
      card.animate(buildCardKeyframes(distance), {
        duration: 550,
        easing: 'linear',
        fill: 'backwards',
      });
    };

    const checkTriggers = () => {
      if (reducedMotion) return;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      const isMobile = vw <= 820;

      if (!partnersTriggered && partnersPanelRef.current) {
        const top = partnersPanelRef.current.getBoundingClientRect().top;
        const threshold = isMobile ? vh * 0.6 : vh * 0.25;
        if (top < threshold) {
          partnersTriggered = true;
          runTitleReveal(partnersHeadRef.current, partnersCopyRef.current, partnersLinkRef.current);
        }
      }

      if (!isMobile) {
        if (!servicesDesktopTriggered && servicesPanelRef.current) {
          const top = servicesPanelRef.current.getBoundingClientRect().top;
          if (top < vh * 0.25) {
            servicesDesktopTriggered = true;
            // Card 1 at 0 ms
            cardTriggered[0] = true;
            runCardRise(cardRefs.current[0], 448);
            // Title at 270 ms
            timeouts.push(
              window.setTimeout(() => {
                servicesTitleMobileTriggered = true;
                runTitleReveal(
                  servicesHeadRef.current,
                  servicesCopyRef.current,
                  servicesLinkRef.current
                );
              }, 270)
            );
            // Card 2 at 333 ms
            timeouts.push(
              window.setTimeout(() => {
                cardTriggered[1] = true;
                runCardRise(cardRefs.current[1], 448);
              }, 333)
            );
            // Card 3 at 667 ms
            timeouts.push(
              window.setTimeout(() => {
                cardTriggered[2] = true;
                runCardRise(cardRefs.current[2], 448);
              }, 667)
            );
          }
        }
      } else {
        if (!servicesTitleMobileTriggered && servicesPanelRef.current) {
          const top = servicesPanelRef.current.getBoundingClientRect().top;
          if (top < vh * 0.6) {
            servicesTitleMobileTriggered = true;
            runTitleReveal(servicesHeadRef.current, servicesCopyRef.current, servicesLinkRef.current);
          }
        }
        cardRefs.current.forEach((card, idx) => {
          if (cardTriggered[idx] || !card) return;
          const top = card.getBoundingClientRect().top;
          if (top < vh * 0.92) {
            cardTriggered[idx] = true;
            runCardRise(card, 537.6);
          }
        });
      }
    };

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;

      if (lenis) {
        lenis.raf(now);
      }

      if (!reducedMotion && marqueeTrackRef.current) {
        const setWidth = measureSetWidth();
        if (setWidth > 0) {
          marqueeOffset += 90 * currentU * dt;
          if (marqueeOffset >= setWidth) {
            marqueeOffset -= setWidth;
          }
          marqueeTrackRef.current.style.transform = `translate3d(${-marqueeOffset}px, 0, 0)`;
        }
      }

      if (!reducedMotion && !win.__REC) {
        heroLoop?.tick();
        iconLoop?.tick();
        drawIcons();
      }

      checkTriggers();
      rafId = requestAnimationFrame(frame);
    };

    if (!reducedMotion) {
      rafId = requestAnimationFrame(frame);
    } else {
      handleReducedDraw();
    }

    return () => {
      cancelAnimationFrame(rafId);
      timeouts.forEach((t) => clearTimeout(t));
      window.removeEventListener('resize', setUnit);
      document.removeEventListener('click', handleAnchorClick);
      if (reducedMotion) {
        feedA?.removeEventListener('loadeddata', handleReducedDraw);
        feedA?.removeEventListener('seeked', handleReducedDraw);
        window.removeEventListener('scroll', handleReducedDraw);
      }
      lenis?.destroy();
    };
  }, []);

  const handleCardClick = (idx: number, e: React.MouseEvent) => {
    const isTouch = window.matchMedia('(hover: none)').matches;
    if (!isTouch) return;
    const anchor = (e.target as HTMLElement | null)?.closest('a');
    if (anchor && activeCard === idx) {
      return;
    }
    e.preventDefault();
    setActiveCard((prev) => (prev === idx ? null : idx));
  };

  const handleCardKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveCard((prev) => (prev === idx ? null : idx));
    }
  };

  return (
    <main>
      {/* Section 1: Hero */}
      <header className="hero" id="top">
        <div className="stage">
          <div className="headline-block">
            <h1 className="hero-h1" aria-label="Calm Defence for Busy Teams.">
              <span aria-hidden="true" style={{display: 'block'}}>
                Calm Defence
              </span>
              <span className="hero-h1-row" aria-hidden="true">
                <LayersSvg />
                <span>for Busy Teams.</span>
              </span>
            </h1>

            <a className="hero-contact-row" href="#contact">
              <span className="circle-arrow circle-arrow--hero" aria-hidden="true">
                <ArrowSvg strokeColor="#ffffff" />
              </span>
              <span>Contact Us</span>
              <span className="short-rule" aria-hidden="true" />
            </a>

            <div className="full-rule" aria-hidden="true" />

            <p className="hero-copy">
              Nightward helps modern teams stay ahead of threats with intelligent monitoring, rapid
              response and security built for what&apos;s next.
            </p>
          </div>

          <div className="hero-media" aria-hidden="true">
            <video
              ref={heroVideoARef}
              className="hero-video"
              src={HERO_VIDEO_URL}
              poster={HERO_POSTER_URL}
              muted
              playsInline
              preload="auto"
              crossOrigin="anonymous"
            />
            <video
              ref={heroVideoBRef}
              className="hero-video hero-video--b"
              src={HERO_VIDEO_URL}
              muted
              playsInline
              preload="auto"
              crossOrigin="anonymous"
            />
          </div>
        </div>

        {/* Cut-out tabs & concave fillets */}
        <div className="tab tab--logo" aria-hidden="true" />
        <div className="tab tab--right" aria-hidden="true" />
        <div className="tab tab--crazy" aria-hidden="true" />
        <div className="fillet fillet--f1" aria-hidden="true" />
        <div className="fillet fillet--f2" aria-hidden="true" />
        <div className="fillet fillet--f3" aria-hidden="true" />
        <div className="fillet fillet--f4" aria-hidden="true" />
        <div className="fillet fillet--f5" aria-hidden="true" />
        <div className="fillet fillet--f6" aria-hidden="true" />

        {/* Logo */}
        <a className="logo" href="#top">
          <span className="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
              <path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5z" />
            </svg>
          </span>
          <span>NIGHTWARD</span>
        </a>

        {/* Navigation Pill */}
        <nav className="nav-pill" aria-label="Main">
          <a href="#services">Services</a>
          <a href="#top">Pricing</a>
          <a href="#partners">About</a>
          <a href="#contact">Contact us</a>
        </nav>

        {/* Top-right pills */}
        <div className="hero-actions">
          <div style={{position: 'relative'}}>
            <button
              type="button"
              className="pill pill--lang"
              aria-haspopup="listbox"
              aria-expanded={langOpen}
              aria-label={`Language: ${lang}`}
              onClick={() => setLangOpen((o) => !o)}
            >
              <span>{lang}</span>
              <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
                <path
                  d="M2 3.5l3 3 3-3"
                  stroke="#ffffff"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {langOpen ? (
              <div
                role="listbox"
                aria-label="Select language"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  minWidth: '100%',
                  background: '#000000',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '14px',
                  padding: '6px',
                  zIndex: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                {(['English', 'Français', 'Deutsch'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={lang === option}
                    onClick={() => {
                      setLang(option);
                      setLangOpen(false);
                    }}
                    style={{
                      background: lang === option ? 'rgba(169,165,243,0.18)' : 'transparent',
                      color: lang === option ? '#a9a5f3' : '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '7px 12px',
                      fontSize: 'calc(14 * var(--u))',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <a className="pill pill--connect" href="#contact">
            <span className="circle-arrow circle-arrow--connect" aria-hidden="true">
              <ArrowSvg strokeColor="#141123" />
            </span>
            <span>Let&apos;s Connect</span>
          </a>
        </div>

        {/* Crazy mode */}
        <div className="crazy-mode" role="group" aria-label="Crazy mode">
          <span className="crazy-label">Crazy mode</span>
          <div className="crazy-buttons">
            <button
              type="button"
              className="crazy-btn"
              aria-pressed={crazyMode}
              onClick={() => setCrazyMode(true)}
            >
              On
            </button>
            <button
              type="button"
              className="crazy-btn"
              aria-pressed={!crazyMode}
              onClick={() => setCrazyMode(false)}
            >
              Off
            </button>
          </div>
        </div>
      </header>

      {/* Section 2: Partners */}
      <section className="panel panel--partners" id="partners" ref={partnersPanelRef}>
        <div className="panel-head" ref={partnersHeadRef}>
          <h2 className="panel-title">Our Partners</h2>
        </div>

        <div className="panel-hairline" aria-hidden="true" />

        <p className="panel-copy" ref={partnersCopyRef}>
          We work with industry-leading technology partners to build stronger, safer and more
          resilient organisations. Together, we make security simpler, smarter and more effective.
        </p>

        <a className="panel-link" id="contact" href="#contact" ref={partnersLinkRef}>
          <span className="circle-arrow circle-arrow--partners" aria-hidden="true">
            <ArrowSvg strokeColor="#141123" />
          </span>
          <span>Contact Us</span>
        </a>

        <div className="marquee">
          <div className="marquee-track" ref={marqueeTrackRef}>
            {[0, 1, 2, 3].map((setIdx) =>
              PARTNERS.map((partner) => (
                <div
                  key={`${setIdx}-${partner.id}`}
                  className="partner-card"
                  aria-hidden={setIdx > 0 ? true : undefined}
                >
                  <PartnerMark id={partner.id} />
                  <span className="partner-name">{partner.name}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Services */}
      <section className="panel panel--services" id="services" ref={servicesPanelRef}>
        <div className="panel-head" ref={servicesHeadRef}>
          <h2 className="panel-title">How can Nightward help?</h2>
        </div>

        <div className="panel-hairline" aria-hidden="true" />

        <p className="panel-copy" ref={servicesCopyRef}>
          From 24/7 monitoring to proactive testing, we give you the visibility and control to
          stay ahead of threats, meet compliance and build long-term resilience.
        </p>

        <a className="panel-link" href="#services" ref={servicesLinkRef}>
          <span className="circle-arrow circle-arrow--services" aria-hidden="true">
            <ArrowSvg strokeColor="#141123" />
          </span>
          <span>Services</span>
        </a>

        <div className="cards-grid">
          {SERVICES.map((service, idx) => (
            <article
              key={service.num}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              tabIndex={0}
              className={`card${service.twoLine ? ' card--two-line' : ''}${
                activeCard === idx ? ' on' : ''
              }`}
              onClick={(e) => handleCardClick(idx, e)}
              onKeyDown={(e) => handleCardKeyDown(idx, e)}
            >
              <div className="face face--base">
                <span className="card-num">{service.num}</span>
                <h3 className="card-title">
                  {service.titleLine1}
                  {service.titleLine2 ? (
                    <>
                      <br />
                      {service.titleLine2}
                    </>
                  ) : null}
                </h3>
                <a className="card-more" href="#services">
                  <span className="card-more-circle" aria-hidden="true">
                    <ArrowSvg strokeColor="#000000" />
                  </span>
                  <span>Learn more</span>
                </a>
              </div>

              <div className="face face--fill" aria-hidden="true">
                <span className="card-num">{service.num}</span>
                <h3 className="card-title">
                  {service.titleLine1}
                  {service.titleLine2 ? (
                    <>
                      <br />
                      {service.titleLine2}
                    </>
                  ) : null}
                </h3>
                <p className="card-desc">{service.desc}</p>
                <a className="card-more" href="#services" tabIndex={-1}>
                  <span className="card-more-circle" aria-hidden="true">
                    <ArrowSvg strokeColor="#f8ec9e" />
                  </span>
                  <span>Learn more</span>
                </a>
              </div>

              <canvas
                ref={(el) => {
                  canvasRefs.current[idx] = el;
                }}
                className={`icon-canvas ${service.canvasClass}`}
                aria-hidden="true"
              />
            </article>
          ))}
        </div>
      </section>

      {/* Hidden icon-sheet feed videos (never display: none) */}
      <video
        ref={iconFeedARef}
        className="feed-video"
        src={ICON_VIDEO_URL}
        muted
        playsInline
        preload="auto"
        crossOrigin="anonymous"
        aria-hidden="true"
      />
      <video
        ref={iconFeedBRef}
        className="feed-video"
        src={ICON_VIDEO_URL}
        muted
        playsInline
        preload="auto"
        crossOrigin="anonymous"
        aria-hidden="true"
      />
    </main>
  );
}
