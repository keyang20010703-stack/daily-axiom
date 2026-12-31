import React, { useEffect, useRef } from 'react';

export interface DiveMilestone {
  depth: number;
  label: string;
  answer: string;
  isUnique: boolean;
}

interface OceanDiveSceneProps {
  targetDepth: number; // total metres 0..5000+
  isDiving: boolean;
  lastPlungeBurst: { id: number; delta: number; label: string; isUnique: boolean } | null;
  wobbleTrigger: number;
  milestones: DiveMilestone[];
}

export interface OceanZone {
  name: string;
  subtitle: string;
  minDepth: number;
  badgeBg: string;
  badgeColor: string;
  topRGB: [number, number, number];
  botRGB: [number, number, number];
}

export const OCEAN_ZONES: OceanZone[] = [
  {
    name: 'SUNLIGHT ZONE',
    subtitle: '0m – 700m • Coral Shallows',
    minDepth: 0,
    badgeBg: 'rgba(56, 189, 248, 0.22)',
    badgeColor: '#e0f7ff',
    topRGB: [44, 178, 206],
    botRGB: [22, 128, 160],
  },
  {
    name: 'TWILIGHT ZONE',
    subtitle: '700m – 1,500m • Manta Current',
    minDepth: 700,
    badgeBg: 'rgba(56, 189, 248, 0.2)',
    badgeColor: '#bae6fd',
    topRGB: [21, 108, 144],
    botRGB: [12, 64, 96],
  },
  {
    name: 'MIDNIGHT ZONE',
    subtitle: '1,500m – 2,500m • Bioluminescent Drift',
    minDepth: 1500,
    badgeBg: 'rgba(168, 85, 247, 0.24)',
    badgeColor: '#e9d5ff',
    topRGB: [11, 47, 78],
    botRGB: [7, 25, 48],
  },
  {
    name: 'ABYSSAL ZONE',
    subtitle: '2,500m – 3,600m • Crystal Seafloor',
    minDepth: 2500,
    badgeBg: 'rgba(45, 212, 191, 0.22)',
    badgeColor: '#99f6e4',
    topRGB: [6, 22, 42],
    botRGB: [3, 12, 26],
  },
  {
    name: 'HADAL TRENCH',
    subtitle: '3,600m+ • The Sunken Axiom',
    minDepth: 3600,
    badgeBg: 'rgba(245, 196, 81, 0.24)',
    badgeColor: '#fde68a',
    topRGB: [4, 14, 30],
    botRGB: [2, 7, 16],
  },
];

export function getOceanZone(depth: number): OceanZone {
  let current = OCEAN_ZONES[0];
  for (const z of OCEAN_ZONES) {
    if (depth >= z.minDepth) current = z;
  }
  return current;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpRGB(c1: [number, number, number], c2: [number, number, number], t: number): string {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}

function getZoneGradientColors(depth: number): { top: string; bot: string } {
  const clamped = Math.max(0, depth);
  let idx = 0;
  for (let i = 0; i < OCEAN_ZONES.length - 1; i++) {
    if (clamped >= OCEAN_ZONES[i].minDepth) idx = i;
  }
  const cur = OCEAN_ZONES[idx];
  const next = OCEAN_ZONES[Math.min(OCEAN_ZONES.length - 1, idx + 1)];
  const span = Math.max(1, next.minDepth - cur.minDepth);
  const t = cur === next ? 0 : Math.min(1, Math.max(0, (clamped - cur.minDepth) / span));
  return {
    top: lerpRGB(cur.topRGB, next.topRGB, t),
    bot: lerpRGB(cur.botRGB, next.botRGB, t),
  };
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  wobble: number;
  alpha: number;
}

interface Creature {
  kind: 'fish' | 'manta' | 'jelly' | 'angler' | 'whale';
  x: number;
  worldDepth: number; // metres
  vx: number;
  size: number;
  phase: number;
  hue: string;
}

interface SonarRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  ttl: number;
  maxTtl: number;
}

const CANVAS_W = 860;
const CANVAS_H = 310;
const PX_PER_METRE = 0.62; // visual parallax scale

export const OceanDiveScene: React.FC<OceanDiveSceneProps> = ({
  targetDepth,
  isDiving,
  lastPlungeBurst,
  wobbleTrigger,
  milestones,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef({
    displayDepth: targetDepth,
    targetDepth,
    velocity: 0,
    tilt: 0,
    wobble: 0,
    lastBurstId: 0,
    burstBanner: null as { text: string; sub: string; color: string; ttl: number } | null,
    bubbles: Array.from({ length: 46 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      r: 1.5 + Math.random() * 4.2,
      vy: 20 + Math.random() * 45,
      wobble: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.45,
    })) as Bubble[],
    creatures: [
      // Sunlight fish schools (120m - 650m)
      ...Array.from({ length: 12 }, (_, i) => ({
        kind: 'fish' as const,
        x: (i * 93) % CANVAS_W,
        worldDepth: 110 + (i * 44),
        vx: (i % 2 === 0 ? 1 : -1) * (28 + (i % 4) * 10),
        size: 8 + (i % 3) * 3,
        phase: i * 0.9,
        hue: i % 3 === 0 ? '#f59e0b' : i % 3 === 1 ? '#fb7185' : '#fde047',
      })),
      // Twilight Manta Rays (780m - 1450m)
      { kind: 'manta' as const, x: 180, worldDepth: 880, vx: 26, size: 34, phase: 0.4, hue: '#7dd3fc' },
      { kind: 'manta' as const, x: 640, worldDepth: 1260, vx: -22, size: 28, phase: 2.1, hue: '#93c5fd' },
      // Midnight Whale Silhouette & Bioluminescent Jellyfish (1550m - 2600m)
      { kind: 'whale' as const, x: 520, worldDepth: 1780, vx: -12, size: 92, phase: 0, hue: 'rgba(125, 211, 252, 0.16)' },
      ...Array.from({ length: 8 }, (_, i) => ({
        kind: 'jelly' as const,
        x: 70 + ((i * 117) % (CANVAS_W - 140)),
        worldDepth: 1520 + i * 165,
        vx: (i % 2 === 0 ? 1 : -1) * 7,
        size: 16 + (i % 3) * 5,
        phase: i * 1.1,
        hue: i % 2 === 0 ? '#c084fc' : '#22d3ee',
      })),
      // Abyssal Bioluminescent Lantern Fish & Crystal Jellyfish (2600m - 4800m)
      ...Array.from({ length: 6 }, (_, i) => ({
        kind: 'angler' as const,
        x: 90 + ((i * 151) % (CANVAS_W - 180)),
        worldDepth: 2650 + i * 320,
        vx: (i % 2 === 0 ? 1 : -1) * 18,
        size: 16,
        phase: i * 1.5,
        hue: '#34d399',
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        kind: 'jelly' as const,
        x: 110 + ((i * 139) % (CANVAS_W - 220)),
        worldDepth: 3450 + i * 240,
        vx: (i % 2 === 0 ? -1 : 1) * 9,
        size: 19,
        phase: i * 0.8,
        hue: '#fbbf24',
      })),
    ] as Creature[],
    rings: [] as SonarRing[],
    sparks: [] as Spark[],
    snow: Array.from({ length: 65 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      size: 1 + Math.random() * 2.2,
      speed: 8 + Math.random() * 18,
      glow: Math.random() > 0.65,
      phase: Math.random() * Math.PI * 2,
    })),
  });

  useEffect(() => {
    stateRef.current.targetDepth = targetDepth;
  }, [targetDepth]);

  useEffect(() => {
    if (wobbleTrigger > 0) {
      stateRef.current.wobble = 1.0;
    }
  }, [wobbleTrigger]);

  useEffect(() => {
    if (!lastPlungeBurst || lastPlungeBurst.id === stateRef.current.lastBurstId) return;
    const st = stateRef.current;
    st.lastBurstId = lastPlungeBurst.id;

    const subX = CANVAS_W * 0.48;
    const subY = CANVAS_H * 0.52;
    const ringColor = lastPlungeBurst.isUnique ? '#fbbf24' : '#38bdf8';

    // Sonar shockwaves!
    st.rings.push({ x: subX, y: subY, radius: 18, maxRadius: 210, color: ringColor, alpha: 0.95 });
    if (lastPlungeBurst.isUnique) {
      st.rings.push({ x: subX, y: subY, radius: 6, maxRadius: 290, color: '#fde68a', alpha: 0.85 });
    }

    // Burst sparks & velocity bubbles
    const sparkCount = lastPlungeBurst.isUnique ? 34 : 16;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 165;
      st.sparks.push({
        x: subX,
        y: subY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        color: lastPlungeBurst.isUnique
          ? i % 2 === 0
            ? '#fbbf24'
            : '#67e8f9'
          : '#7dd3fc',
        size: 2.2 + Math.random() * 3.2,
        ttl: 0.9 + Math.random() * 0.5,
        maxTtl: 1.4,
      });
    }

    st.burstBanner = {
      text: `+${lastPlungeBurst.delta}m`,
      sub: lastPlungeBurst.label,
      color: lastPlungeBurst.isUnique ? '#fde047' : '#bae6fd',
      ttl: 2.1,
    };
  }, [lastPlungeBurst]);

  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const drawSubmarine = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      tiltRad: number,
      time: number,
      darkness: number,
      turbo: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tiltRad);

      // 1. Volumetric Twin Searchlight Beam (dramatically brighter in deep dark zones!)
      const beamAlpha = 0.14 + darkness * 0.34;
      const beamLen = 200 + darkness * 120;
      const beamGrad = ctx.createLinearGradient(34, 2, 34 + beamLen, 16);
      beamGrad.addColorStop(0, `rgba(254, 243, 199, ${beamAlpha})`);
      beamGrad.addColorStop(0.55, `rgba(125, 211, 252, ${beamAlpha * 0.48})`);
      beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(34, -4);
      ctx.lineTo(34 + beamLen, -52 - darkness * 24);
      ctx.lineTo(34 + beamLen, 62 + darkness * 24);
      ctx.lineTo(34, 12);
      ctx.closePath();
      ctx.fill();

      // 2. Rear Brass Propeller (spins faster during dive plunge!)
      const propSpeed = 9 + turbo * 26;
      const propBladeH = 12 * Math.abs(Math.sin(time * propSpeed));
      ctx.fillStyle = '#d99b26';
      ctx.fillRect(-46, -2.5, 10, 5);
      ctx.fillStyle = '#f5c451';
      ctx.beginPath();
      ctx.ellipse(-47, 0, 3.5, Math.max(2.5, propBladeH), 0, 0, Math.PI * 2);
      ctx.fill();

      // Tail stabilizer fin
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(-36, -4);
      ctx.lineTo(-44, -15);
      ctx.lineTo(-27, -11);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-36, 4);
      ctx.lineTo(-44, 14);
      ctx.lineTo(-27, 10);
      ctx.closePath();
      ctx.fill();

      // 3. Conning Tower / Periscope Hatch
      ctx.fillStyle = '#e5a93c';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-14, -27, 24, 14, [6, 6, 0, 0]);
      ctx.fill();
      ctx.stroke();

      // Brass periscope
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-2, -27);
      ctx.lineTo(-2, -36);
      ctx.lineTo(6, -36);
      ctx.stroke();

      // 4. Main Hull (Vintage Brass & Warm Ivory Bathysphere)
      const hullGrad = ctx.createLinearGradient(0, -18, 0, 20);
      hullGrad.addColorStop(0, '#fef3c7');
      hullGrad.addColorStop(0.35, '#f5b841');
      hullGrad.addColorStop(0.85, '#c2781a');
      hullGrad.addColorStop(1, '#7c3f0c');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 39, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crimson racing stripe & rivets
      ctx.strokeStyle = '#b8323b';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-26, 2);
      ctx.lineTo(14, 2);
      ctx.stroke();

      // 5. Large Front Panoramic Glass Dome Porthole
      const domeGrad = ctx.createRadialGradient(20, -4, 2, 22, 0, 14);
      domeGrad.addColorStop(0, '#e0f2fe');
      domeGrad.addColorStop(0.55, '#38bdf8');
      domeGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(21, -1, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glass specular glint
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(17, -5, 3.8, 2, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Side portholes
      for (const px of [-14, 0]) {
        ctx.fillStyle = '#bae6fd';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, -3, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Headlight lamp bulb glow
      ctx.save();
      ctx.fillStyle = '#fef9c3';
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(35, 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    };

    const drawCreature = (ctx: CanvasRenderingContext2D, c: Creature, sy: number, time: number, darkness: number) => {
      ctx.save();
      ctx.translate(c.x, sy);
      if (c.vx < 0) ctx.scale(-1, 1);

      if (c.kind === 'fish') {
        const wag = Math.sin(time * 7 + c.phase) * 3;
        ctx.fillStyle = c.hue;
        ctx.globalAlpha = Math.max(0.25, 0.9 - darkness * 0.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, c.size, c.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-c.size + 1, 0);
        ctx.lineTo(-c.size - 7, -5 + wag);
        ctx.lineTo(-c.size - 7, 5 + wag);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(c.size * 0.45, -1, 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'manta') {
        const flap = Math.sin(time * 2.4 + c.phase) * 8;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(c.size, 0);
        ctx.quadraticCurveTo(0, -c.size * 0.9 + flap, -c.size * 0.7, 0);
        ctx.quadraticCurveTo(0, c.size * 0.9 - flap, c.size, 0);
        ctx.fill();
        ctx.stroke();
        // Long tail
        ctx.beginPath();
        ctx.moveTo(-c.size * 0.7, 0);
        ctx.lineTo(-c.size * 1.5, flap * 0.3);
        ctx.stroke();
      } else if (c.kind === 'whale') {
        ctx.fillStyle = c.hue;
        ctx.beginPath();
        ctx.ellipse(0, 0, c.size, c.size * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-c.size * 0.85, 0);
        ctx.lineTo(-c.size * 1.25, -24);
        ctx.lineTo(-c.size * 1.05, 0);
        ctx.lineTo(-c.size * 1.25, 22);
        ctx.closePath();
        ctx.fill();
      } else if (c.kind === 'jelly') {
        const pulse = Math.sin(time * 3.1 + c.phase);
        const bellW = c.size * (0.85 + pulse * 0.14);
        const bellH = c.size * (0.72 - pulse * 0.08);
        ctx.shadowColor = c.hue;
        ctx.shadowBlur = 16;
        ctx.fillStyle = c.hue + '55';
        ctx.strokeStyle = c.hue;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, bellW, Math.PI, 0);
        ctx.quadraticCurveTo(bellW * 0.5, bellH * 0.35, 0, bellH * 0.15);
        ctx.quadraticCurveTo(-bellW * 0.5, bellH * 0.35, -bellW, 0);
        ctx.fill();
        ctx.stroke();

        // Trailing luminous tentacles
        ctx.strokeStyle = c.hue + 'aa';
        ctx.lineWidth = 1.2;
        for (let t = -2; t <= 2; t++) {
          ctx.beginPath();
          ctx.moveTo(t * (bellW * 0.3), 2);
          ctx.quadraticCurveTo(
            t * (bellW * 0.35) + Math.sin(time * 4 + t + c.phase) * 5,
            bellH + 10,
            t * (bellW * 0.25) - Math.sin(time * 4 + t + c.phase) * 4,
            bellH + 22
          );
          ctx.stroke();
        }
      } else if (c.kind === 'angler') {
        // Friendly storybook glowing lantern fish
        ctx.fillStyle = '#0f2942';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, c.size, c.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing lantern lure
        ctx.strokeStyle = '#67e8f9';
        ctx.beginPath();
        ctx.moveTo(4, -c.size * 0.55);
        ctx.quadraticCurveTo(c.size * 0.9, -c.size * 1.25, c.size * 1.25, -c.size * 0.4);
        ctx.stroke();
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(c.size * 1.25, -c.size * 0.35, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const time = now / 1000;
      const st = stateRef.current;

      // Smooth spring-eased dive descent!
      const diff = st.targetDepth - st.displayDepth;
      if (Math.abs(diff) > 0.3) {
        const step = diff * Math.min(1, dt * 3.4);
        st.displayDepth += step;
        st.velocity = Math.min(1, Math.abs(diff) / 280);
      } else {
        st.displayDepth = st.targetDepth;
        st.velocity *= 0.88;
      }

      // Smooth submersible nose tilt when plunging!
      const targetTilt = st.velocity > 0.05 ? Math.min(0.32, st.velocity * 0.35) : 0;
      st.tilt += (targetTilt - st.tilt) * Math.min(1, dt * 6);
      if (st.wobble > 0) st.wobble = Math.max(0, st.wobble - dt * 2.8);

      const depth = st.displayDepth;
      const darkness = Math.min(1, depth / 2400);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // 1. Dynamic Zone Ocean Gradient
          const colors = getZoneGradientColors(depth);
          const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
          bgGrad.addColorStop(0, colors.top);
          bgGrad.addColorStop(1, colors.bot);
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

          // 2. Sunlight God-Rays & Surface Waves (fade naturally as depth > 1100m)
          const sunAlpha = Math.max(0, 1 - depth / 1150);
          if (sunAlpha > 0.01) {
            ctx.save();
            for (let r = 0; r < 6; r++) {
              const rx = 80 + r * 145 + Math.sin(time * 0.6 + r) * 26;
              const rayGrad = ctx.createLinearGradient(rx, 0, rx + 70, CANVAS_H);
              rayGrad.addColorStop(0, `rgba(255, 255, 240, ${0.22 * sunAlpha})`);
              rayGrad.addColorStop(1, 'rgba(255, 255, 240, 0)');
              ctx.fillStyle = rayGrad;
              ctx.beginPath();
              ctx.moveTo(rx - 22, 0);
              ctx.lineTo(rx + 28, 0);
              ctx.lineTo(rx + 95, CANVAS_H);
              ctx.lineTo(rx + 12, CANVAS_H);
              ctx.closePath();
              ctx.fill();
            }

            // Shimmering ocean surface wave if near 0m!
            const surfaceY = 28 - depth * PX_PER_METRE;
            if (surfaceY > -30) {
              ctx.fillStyle = 'rgba(224, 247, 255, 0.35)';
              ctx.beginPath();
              ctx.moveTo(0, 0);
              for (let x = 0; x <= CANVAS_W; x += 20) {
                const wy = surfaceY + Math.sin(x * 0.025 + time * 2.5) * 5;
                ctx.lineTo(x, wy);
              }
              ctx.lineTo(CANVAS_W, 0);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }

          // 3. Parallax Underwater Ridges, Coral Silhouettes & Sunken Geometric Ruins
          const parallaxY = (depth * 0.18) % 240;
          ctx.save();
          ctx.fillStyle = `rgba(3, 18, 34, ${0.18 + darkness * 0.32})`;
          ctx.beginPath();
          ctx.moveTo(0, CANVAS_H);
          for (let x = 0; x <= CANVAS_W; x += 40) {
            const ridge =
              CANVAS_H -
              42 -
              Math.sin(x * 0.011 + depth * 0.002) * 24 -
              Math.cos(x * 0.024) * 12;
            ctx.lineTo(x, ridge);
          }
          ctx.lineTo(CANVAS_W, CANVAS_H);
          ctx.closePath();
          ctx.fill();

          // Sunken Golden Geometric Arches in Hadal Trench (>3200m)
          if (depth > 3100) {
            const ruinAlpha = Math.min(0.45, (depth - 3100) / 800);
            ctx.strokeStyle = `rgba(245, 196, 81, ${ruinAlpha})`;
            ctx.lineWidth = 2;
            for (let k = 0; k < 3; k++) {
              const cx = 170 + k * 260;
              const cy = CANVAS_H - 20 - (parallaxY * 0.25);
              ctx.beginPath();
              ctx.arc(cx, cy, 48 + k * 8, Math.PI, 0);
              ctx.stroke();
              // Sacred triangle inscribed
              ctx.beginPath();
              ctx.moveTo(cx, cy - 42);
              ctx.lineTo(cx - 32, cy);
              ctx.lineTo(cx + 32, cy);
              ctx.closePath();
              ctx.stroke();
            }
          }
          ctx.restore();

          // 4. Marine Snow / Bioluminescent Plankton (rises upward faster when plunging!)
          const plungeBoost = 1 + st.velocity * 9;
          for (const s of st.snow) {
            s.y -= s.speed * plungeBoost * dt;
            s.x += Math.sin(time + s.phase) * 5 * dt;
            if (s.y < -4) {
              s.y = CANVAS_H + 4;
              s.x = Math.random() * CANVAS_W;
            }
            ctx.save();
            if (s.glow && darkness > 0.35) {
              ctx.fillStyle = `rgba(103, 232, 249, ${0.4 + Math.sin(time * 3 + s.phase) * 0.35})`;
              ctx.shadowColor = '#22d3ee';
              ctx.shadowBlur = 8;
            } else {
              ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
            }
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 5. Marine Creatures Mapped by True World Depth!
          for (const c of st.creatures) {
            c.x += c.vx * dt;
            if (c.x > CANVAS_W + 120) c.x = -120;
            if (c.x < -120) c.x = CANVAS_W + 120;

            const screenY = CANVAS_H * 0.52 + (c.worldDepth - depth) * PX_PER_METRE;
            if (screenY > -70 && screenY < CANVAS_H + 70) {
              drawCreature(ctx, c, screenY + Math.sin(time * 2 + c.phase) * 6, time, darkness);
            }
          }

          // 6. Rising Bubbles (plus extra rapid stream behind propeller during plunge!)
          const subX = CANVAS_W * 0.48;
          const subY =
            CANVAS_H * 0.52 +
            Math.sin(time * 2.2) * 5 +
            Math.sin(st.wobble * Math.PI * 6) * st.wobble * 6;

          for (const b of st.bubbles) {
            b.y -= b.vy * (1 + st.velocity * 6) * dt;
            b.x += Math.sin(time * 2 + b.wobble) * 12 * dt;
            if (b.y < -10) {
              // Respawn some bubbles right behind the submarine propeller!
              if (Math.random() < 0.45) {
                b.x = subX - 44 + (Math.random() - 0.5) * 18;
                b.y = subY + (Math.random() - 0.5) * 14;
              } else {
                b.x = Math.random() * CANVAS_W;
                b.y = CANVAS_H + 8;
              }
            }
            ctx.save();
            ctx.strokeStyle = `rgba(224, 242, 254, ${b.alpha})`;
            ctx.fillStyle = `rgba(224, 242, 254, ${b.alpha * 0.22})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // 7. Sonar Shockwave Rings
          for (let i = st.rings.length - 1; i >= 0; i--) {
            const ring = st.rings[i];
            ring.radius += 230 * dt;
            ring.alpha -= 1.05 * dt;
            if (ring.alpha <= 0 || ring.radius > ring.maxRadius) {
              st.rings.splice(i, 1);
              continue;
            }
            ctx.save();
            ctx.strokeStyle = ring.color;
            ctx.globalAlpha = Math.max(0, ring.alpha);
            ctx.lineWidth = 2.6;
            ctx.shadowColor = ring.color;
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // 8. Draw Illustrated Research Submarine
          drawSubmarine(ctx, subX, subY, st.tilt, time, darkness, st.velocity);

          // 9. Discovery Sparks
          for (let i = st.sparks.length - 1; i >= 0; i--) {
            const sp = st.sparks[i];
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.vy -= 18 * dt;
            sp.ttl -= dt;
            if (sp.ttl <= 0) {
              st.sparks.splice(i, 1);
              continue;
            }
            ctx.save();
            ctx.globalAlpha = Math.max(0, sp.ttl / sp.maxTtl);
            ctx.fillStyle = sp.color;
            ctx.shadowColor = sp.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 10. Right-Side Vintage Brass Depth Gauge Ruler (Ticks scroll smoothly!)
          ctx.save();
          const rulerX = CANVAS_W - 68;
          ctx.fillStyle = 'rgba(4, 15, 29, 0.42)';
          ctx.fillRect(rulerX - 10, 0, 78, CANVAS_H);
          ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(rulerX - 10, 0);
          ctx.lineTo(rulerX - 10, CANVAS_H);
          ctx.stroke();

          const startTick = Math.max(0, Math.floor((depth - 300) / 100) * 100);
          const endTick = startTick + 800;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          for (let m = startTick; m <= endTick; m += 100) {
            const ty = CANVAS_H * 0.52 + (m - depth) * PX_PER_METRE;
            if (ty < 8 || ty > CANVAS_H - 8) continue;
            const major = m % 500 === 0;
            ctx.strokeStyle = major ? 'rgba(253, 230, 138, 0.85)' : 'rgba(226, 232, 240, 0.38)';
            ctx.lineWidth = major ? 2 : 1;
            ctx.beginPath();
            ctx.moveTo(rulerX - 10, ty);
            ctx.lineTo(rulerX - (major ? 22 : 16), ty);
            ctx.stroke();
            if (major || m % 200 === 0) {
              ctx.fillStyle = major ? '#fde68a' : 'rgba(226, 232, 240, 0.65)';
              ctx.fillText(`${m}m`, rulerX - 4, ty + 3);
            }
          }

          // Live Depth Pointer Arrow on Ruler
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(rulerX - 10, CANVAS_H * 0.52);
          ctx.lineTo(rulerX - 20, CANVAS_H * 0.52 - 5);
          ctx.lineTo(rulerX - 20, CANVAS_H * 0.52 + 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // 11. Floating Plunge Depth Burst Text
          if (st.burstBanner && st.burstBanner.ttl > 0) {
            st.burstBanner.ttl -= dt;
            const alpha = Math.min(1, st.burstBanner.ttl * 1.4);
            const rise = (2.1 - st.burstBanner.ttl) * 16;
            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.textAlign = 'center';
            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 12;
            ctx.fillStyle = st.burstBanner.color;
            ctx.font = '800 30px "Fraunces", Georgia, serif';
            ctx.fillText(st.burstBanner.text, subX, subY - 46 - rise);
            ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(st.burstBanner.sub.toUpperCase(), subX, subY - 26 - rise);
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const zone = getOceanZone(targetDepth);

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 16,
        overflow: 'hidden',
        border: '2px solid rgba(22, 33, 62, 0.25)',
        boxShadow: '0 14px 36px rgba(10, 35, 62, 0.22)',
        marginBottom: 18,
        background: '#072136',
      }}
    >
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      />

      {/* Top-Left Live Oceanographic Zone Badge */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '5px 12px',
            borderRadius: 999,
            background: zone.badgeBg,
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255,255,255,0.28)',
            color: zone.badgeColor,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.07em',
            width: 'fit-content',
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: isDiving ? '#fde047' : '#38bdf8',
              boxShadow: '0 0 8px currentColor',
            }}
          />
          {zone.name}
        </div>
        <div
          style={{
            fontSize: 11.5,
            color: 'rgba(241, 245, 249, 0.85)',
            fontWeight: 600,
            textShadow: '0 1px 4px rgba(0,0,0,0.6)',
            paddingLeft: 4,
          }}
        >
          {zone.subtitle}
        </div>
      </div>

      {/* Bottom-Left Big Vintage Depth Odometer */}
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: 16,
          padding: '8px 14px',
          borderRadius: 12,
          background: 'rgba(5, 18, 34, 0.62)',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(245, 196, 81, 0.42)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'baseline',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 800, color: '#fde68a', letterSpacing: '0.08em' }}>
          DEPTH
        </span>
        <span className="font-mono" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>
          {targetDepth.toLocaleString()}m
        </span>
        {milestones.length > 0 && (
          <span style={{ fontSize: 11, color: '#bae6fd', fontWeight: 600 }}>
            • {milestones.length} dive{milestones.length === 1 ? '' : 's'} logged
          </span>
        )}
      </div>

      {/* Subtle Dive Depth Progress Strip along very bottom */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 4,
          background: 'rgba(255,255,255,0.12)',
        }}
      >
        <div
          style={{
            width: `${Math.min(100, (targetDepth / 4500) * 100)}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #38bdf8, #a855f7, #fbbf24)',
            transition: 'width 0.7s ease-out',
          }}
        />
      </div>
    </div>
  );
};
