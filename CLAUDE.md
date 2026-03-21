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
    │  POST /api/queue    {imageBase64, mimeType, prompt, denoise, backgroundPrompt, skipComposite, allowExtraChars}
    │  GET  /api/progress/:promptId   (polled every 2s)
    │  POST /api/cancel/:promptId
    ▼
Express (:3001)  ← server.ts
    │  POST /upload/image   upload source image to ComfyUI
    │  POST /prompt         queue FLUX.1-dev img2img workflow
    │  GET  /history/:id    poll for completion
    │  GET  /view?filename= fetch result image
    │  WS   /ws?clientId=   real-time progress events
    ▼
ComfyUI (:8188)  →  FLUX.1-dev img2img  →  base64 response
```

**Why Express proxy:** ComfyUI has no CORS headers, so all ComfyUI calls must go through the server. Vite proxies `/api/*` → `http://localhost:3001` in dev (configured in `vite.config.ts`).

## Key Files

- `server.ts` — Express proxy; `buildWorkflow()` constructs the ComfyUI node graph; split negative prompts (`NEG_BASE` always, `NEG_CHARS` conditionally); `compositeBackground()` locks original bg via background-removal masking; `watchProgress()` uses WebSocket + history polling fallback
- `src/App.tsx` — all UI and state; `transformImage()` computes `denoise`/`skipComposite`/`faceLineMode` from `faithfulness`; modals for custom style and custom background prompts; toaster shows applied settings during processing
- `src/prompts.ts` — 7 style presets + `BACKGROUND_THEMES`; each style has `prompt` and `faceLinesSuffix`; `BASE` constant enforces background preservation and anatomy rules
- `src/index.css` — Tailwind v4 `@theme` tokens: `accent` (#FF4E00), `ink`, `paper` colors; `display` (Anton), `sans` (Inter), `mono` (JetBrains Mono) fonts; `animate-slam` keyframe
- `vite.config.ts` — `/api` proxy to Express, `@` alias to repo root, no env var injection

## Style Presets (`src/prompts.ts`)

7 presets, each with `prompt` (full FLUX prompt) and `faceLinesSuffix` (appended at faithfulness ≥ 80%):

| ID | Name | Notes |
|---|---|---|
| `spider-verse` | Spider-Verse | Default; explicit "NOT Chinese donghua" anchor |
| `ghibli` | Studio Ghibli | Miyazaki soft cel style |
| `cyberpunk` | Cyberpunk | Ghost in the Shell / Akira aesthetic |
| `shonen` | Shonen Battle | Naruto / Dragon Ball Z |
| `watercolor` | Watercolor | European illustration style |
| `stranger-things` | Stranger Things | Dark 80s supernatural horror anime |
| `custom` | Custom ✏️ | User-editable prompt via modal; default pre-filled with Spider-Verse prompt |

`BASE` constant (prepended to every style prompt): locks background unchanged, applies stylization to people only, enforces correct anatomy and exactly 5 fingers.

## Background Themes (`src/prompts.ts`)

8 themes in `BACKGROUND_THEMES`:

| ID | Name | Behaviour |
|---|---|---|
| `lock` | Lock Original | Runs `compositeBackground()` to paste original bg back |
| `studio` | Studio | Appended to FLUX prompt; skipComposite=true |
| `nature` | Nature | Same |
| `city-night` | City Night | Same |
| `anime-scene` | Anime Scene | Same |
| `stranger-things-80s` | Stranger Things | Same |
| `custom` | Custom ✏️ | User-editable prompt via modal; default pre-filled with Studio prompt |

When any non-`lock` theme is selected, `denoise` is floored to `0.60` so FLUX has enough generation strength to paint the new scene.

## Faithfulness Slider Logic (`src/App.tsx`)

```
denoise = 0.15 + ((100 - faithfulness) / 100) * 0.65
```

| Zone | Faithfulness | Denoise range | Behaviour |
|---|---|---|---|
| Face Lines | 80–100% | 0.15–0.28 | Appends `faceLinesSuffix` to prompt; anime lines on face only |
| Balanced | 40–79% | 0.28–0.54 | Normal stylization |
| Creative | 0–39% | 0.54–0.80 | High freedom; `skipComposite=true` even on Lock Original |

`skipComposite = faithfulness <= 40 || backgroundId !== 'lock'`

Non-lock backgrounds additionally floor denoise to 0.60 regardless of faithfulness.

## Negative Prompt Strategy (`server.ts`)

Split into two constants:
- `NEG_BASE` — anatomy/quality/text artifacts (always applied)
- `NEG_CHARS` — no new people/characters (applied unless `allowExtraChars=true`)

`allowExtraChars` toggle is passed from the client; default is `false`.

## Background Lock Compositing (`server.ts`)

When `skipComposite=false` (Lock Original + faithfulness > 40):
1. `@imgly/background-removal-node` (model: `'small'`) removes bg from original → alpha mask
2. `sharp` composites: stylized person (masked) over original background pixels
3. Lazy-imported via `getBgRemoval()` to avoid WASM crash on server startup

## Progress Tracking

- `POST /api/queue` returns `{ promptId }` immediately
- Client polls `GET /api/progress/:promptId` every 2s (no hard timeout — runs until done or cancelled)
- Server uses WebSocket (`ws://127.0.0.1:8188/ws?clientId=X`) for real-time step events + history polling every 3s as fallback
- `clientId` must be the same UUID in both `POST /prompt` (`client_id` field) and the WebSocket URL
- `POST /api/cancel/:promptId` calls ComfyUI `/interrupt` + queue delete

## UI Behaviour Rules

- Controls (style, faithfulness slider, background, extra-chars toggle) are disabled (`opacity-40 pointer-events-none`) while processing
- Change Photo hover overlay is hidden during processing
- Toaster (bottom-right) shows applied settings snapshot on queue; auto-closes on done or cancel; X button dismisses without stopping processing
- Download filename is locked at queue time to `{originalFileName}_{style}[_{bgTheme}]_anime.png`; lock clears after download, on cancel, or on reset
- Regenerate re-queues with current settings (new filename locked at that point)

## ComfyUI Workflow

`buildWorkflow()` in `server.ts`:

```
UNETLoader (flux1-dev, fp8_e4m3fn)
DualCLIPLoader (t5xxl_fp8 + clip_l) → CLIPTextEncode (positive prompt) → FluxGuidance (3.5)
                                      CLIPTextEncode (negative prompt)
LoadImage (uploaded) → VAEEncode ────────────────────────────────────────────┐
                                                                               ▼
                                                KSampler (euler/simple, 20 steps, cfg=1.0, denoise=0.15–0.80)
                                                                               ▼
                                                                         VAEDecode → SaveImage
```

`cfg: 1.0` because FLUX uses `FluxGuidance` node instead of classifier-free guidance.

## Hardware Requirements

- **GPU VRAM:** 12GB minimum, 16GB recommended (FLUX.1-dev loads in fp8 ~8GB VRAM)
- **System RAM:** 16GB minimum — use `t5xxl_fp8_e4m3fn.safetensors` (~4.6GB), not fp16 (~9.2GB), to avoid OOM on 16GB systems
