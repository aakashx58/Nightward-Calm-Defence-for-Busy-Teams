# Nightward — Calm Defence for Busy Teams

Landing page for **Nightward**, a cybersecurity company built around the concept of *"security sold as comfort"*: a pure black outer frame holding a pale grey stage with looped velvet-and-shield video, followed by two black panels featuring an infinite partners marquee and three service cards with live WebGL-matted 3D icons.

<img width="2608" height="1496" alt="Macbook-Air-localhost (2)" src="https://github.com/user-attachments/assets/696d75b9-a1e5-4ccb-8d12-16f0d0b7eba0" />

## Features

- **Responsive Proportional Scaling (`--u`)**: Fluidly scales from a `1440×900` desktop canvas (`width / 1440`) down to mobile (`min(width / 390, 1.5px)` at `820px` and below) with a `2 + 1` tablet card layout (`560px–820px`).
- **Seamless Dual-Video Loops (`LoopPair`)**: Crossfades two synchronized `<video>` feeds over a `0.2s` seam at `1.04×` playback rate, with a deterministic `window.__loops` / `window.__REC` hook.
- **WebGL 1 Difference-Matted Service Icons**: Crops each 3D icon from the shared icon-sheet video feed in real time and keys out the dark background into premultiplied alpha so icons sit cleanly on both the dark base face and butter (`#f8ec9e`) hover/active face.
- **Smooth Scroll & Measured Entrances**: Lenis (`1.1.13`) smooth scrolling (`lerp: 0.067`) paired with WAAPI title slides, paragraph/link fades, staggered card rises, and full `prefers-reduced-motion` support.

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 + custom design tokens (`app/globals.css`)
- **Typography**: Inter (`next/font/google`, weights 400–600)
- **Smooth Scroll**: Lenis `1.1.13`
- **Graphics**: WebGL 1 fragment shader + inline SVG marks

## Project Structure

```text
├── app/
│   ├── globals.css          # Design tokens, --u scaling, desktop & mobile layout rules
│   ├── layout.tsx           # Root layout, Inter font, SEO metadata, pre-hydration --u script
│   └── page.tsx             # Home page entry rendering NightwardPage
├── components/
│   └── NightwardPage.tsx    # Hero, Partners marquee, Services cards, LoopPair, WebGL & Lenis
├── hooks/
│   └── use-mobile.ts        # Viewport breakpoint hook
└── .vscode/
    └── launch.json          # VS Code debug configurations for Next.js
```

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start the development server** (port `3000`):
   ```bash
   npm run dev
   ```

3. **Build for production**:
   ```bash
   npm run build
   npm run start
   ```

4. **Run linter**:
   ```bash
   npm run lint
   ```
