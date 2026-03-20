# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev:all   # start Vite (port 3000) + Express proxy (port 3001) together — use this for development
npm run dev       # Vite only (frontend)
npm run server    # Express proxy only (tsx watch server.ts)
npm run build     # production build to dist/
npm run lint      # TypeScript type-check via tsc --noEmit (no test suite)
npm run clean     # remove dist/
```

## Environment Setup

Copy `.env.example` to `.env.local`. All values have working defaults — only change if your ComfyUI model filenames differ:

```env
COMFYUI_URL=http://127.0.0.1:8188
COMFYUI_MODEL=flux1-dev.safetensors
COMFYUI_VAE=ae.safetensors
COMFYUI_CLIP1=t5xxl_fp8_e4m3fn.safetensors
COMFYUI_CLIP2=clip_l.safetensors
```

ComfyUI must be running before starting the app. The Express server checks ComfyUI connectivity on startup and logs a warning if unreachable.

## Architecture

Two-process setup: Vite dev server (frontend) + Express proxy server (backend). Both start with `npm run dev:all` via `concurrently`.

```
Browser (React :3000)
    │  POST /api/transform {imageBase64, mimeType, prompt, denoise}
    ▼
Express (:3001)  ← server.ts
    │  POST /upload/image   upload source image
    │  POST /prompt         queue FLUX.1-dev img2img workflow
    │  GET  /history/:id    poll every 2s (300s timeout)
    │  GET  /view?filename= fetch result image
    ▼
ComfyUI (:8188)  →  FLUX.1-dev img2img  →  base64 response
```

**Why Express proxy:** ComfyUI has no CORS headers, so all ComfyUI calls must go through the server. Vite proxies `/api/*` → `http://localhost:3001` in dev (configured in `vite.config.ts`).

## Key Files

- `server.ts` — Express proxy; `buildWorkflow()` constructs the ComfyUI FLUX.1-dev img2img node graph; env vars control model filenames
- `src/App.tsx` — all UI and state; calls `POST /api/transform`; contains `resizeImage()` (1024×1024 max before sending)
- `src/prompts.ts` — 5 style presets (Spider-Verse default, Ghibli, Cyberpunk, Shonen, Watercolor); imported by App.tsx for the style selector
- `src/index.css` — Tailwind v4 `@theme` tokens: `accent` (#FF4E00), `ink`, `paper` colors; `display` (Anton), `sans` (Inter), `mono` (JetBrains Mono) fonts; `animate-slam` keyframe
- `vite.config.ts` — `/api` proxy to Express, `@` alias to repo root, no env var injection

## ComfyUI Workflow

`buildWorkflow()` in `server.ts` constructs this node graph for every request:

```
UNETLoader (flux1-dev, fp8_e4m3fn)
DualCLIPLoader (t5xxl_fp8 + clip_l) → CLIPTextEncode (prompt) → FluxGuidance (3.5)
                                      CLIPTextEncode ("")
LoadImage (uploaded) → VAEEncode ─────────────────────────────────┐
                                                                    ▼
                                                              KSampler (euler/simple, 20 steps, cfg=1.0, denoise=0.4–0.75)
                                                                    ▼
                                                              VAEDecode → SaveImage
```

Key parameters: `denoise` (0.55 default) controls likeness vs creativity. `cfg: 1.0` because FLUX uses `FluxGuidance` node instead of classifier-free guidance.

## Styling

Tailwind CSS v4 via `@tailwindcss/vite` plugin. Use theme tokens (`bg-accent`, `text-ink`, `bg-paper`, `font-display`, `font-mono`) — do not use raw hex values. Animations use `motion/react` (Framer Motion v12) for entrance/exit; `animate-slam` CSS class for the hero heading.

## Hardware Requirements

- **GPU VRAM:** 12GB minimum, 16GB recommended (FLUX.1-dev loads in fp8 ~8GB VRAM)
- **System RAM:** 16GB minimum — use `t5xxl_fp8_e4m3fn.safetensors` (~4.6GB), not fp16 (~9.2GB), to avoid OOM on 16GB systems
