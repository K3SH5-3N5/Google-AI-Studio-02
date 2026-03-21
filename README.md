# Anime Portrait Studio

Transform photos into anime-style artwork using **FLUX.1-dev** image-to-image via a local **ComfyUI** backend. No cloud AI API keys required — your photos never leave your machine.

## Features

- **7 style presets** — Spider-Verse, Studio Ghibli, Cyberpunk, Shonen Battle, Watercolor, Stranger Things, + Custom (editable prompt)
- **Faithfulness slider** — 0–100% maps to FLUX denoising strength
  - **Face Lines (80–100%)** — minimal denoise; anime ink lines on face only, maximum likeness
  - **Balanced (40–79%)** — moderate stylization of face and clothing
  - **Creative (0–39%)** — high freedom; background may also change
- **Background themes** — Lock Original, Studio, Nature, City Night, Anime Scene, Stranger Things 80s, Custom (editable prompt)
- **Background lock** — server-side compositing pastes the original background back over the stylized foreground (faithful/balanced modes with Lock Original)
- **No new characters** — default negative prompt blocks FLUX from adding extra people; toggle to allow
- **Real-time progress** — live step counter and elapsed time via ComfyUI WebSocket
- **Cancel** — interrupts ComfyUI mid-generation and clears the queue
- **Locked download filename** — captures style + background at queue time; doesn't drift if settings change after

## Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js | 18+ |
| ComfyUI | Latest (Windows installer or portable) |
| NVIDIA GPU | 12GB+ VRAM (16GB recommended) |
| System RAM | 16GB minimum |

## Local Setup

### 1. ComfyUI Models

Download and place these files into your ComfyUI `models/` folder:

| File | Folder | Source |
|------|--------|--------|
| `flux1-dev.safetensors` | `models/unet/` | `huggingface.co/black-forest-labs/FLUX.1-dev` (gated — accept license first) |
| `ae.safetensors` | `models/vae/` | `huggingface.co/black-forest-labs/FLUX.1-dev` |
| `t5xxl_fp8_e4m3fn.safetensors` | `models/clip/` | `huggingface.co/comfyanonymous/flux_text_encoders` |
| `clip_l.safetensors` | `models/clip/` | `huggingface.co/comfyanonymous/flux_text_encoders` |

> Use `t5xxl_fp8_e4m3fn.safetensors` (~4.6 GB), **not** `t5xxl_fp16` (~9.2 GB) — fp16 causes OOM on 16 GB systems.

### 2. App Setup

```bash
npm install
cp .env.example .env.local   # edit only if your model filenames differ from defaults
```

### 3. Run

```bash
# Terminal 1 — start ComfyUI (Windows portable)
run_nvidia_gpu.bat
# or launch ComfyUI Desktop app

# Terminal 2 — start app (Vite + Express together)
npm run dev:all
```

Open `http://localhost:3000`.

### Environment Variables (`.env.local`)

```env
COMFYUI_URL=http://127.0.0.1:8188
COMFYUI_MODEL=flux1-dev.safetensors
COMFYUI_VAE=ae.safetensors
COMFYUI_CLIP1=t5xxl_fp8_e4m3fn.safetensors
COMFYUI_CLIP2=clip_l.safetensors
```

## Scripts

```bash
npm run dev:all   # start Vite (port 3000) + Express proxy (port 3001) together
npm run dev       # Vite only
npm run server    # Express proxy only
npm run build     # production build
npm run lint      # TypeScript type-check
```

## Architecture

```
Browser (React/Vite :3000)
    │  POST /api/queue    {imageBase64, prompt, denoise, backgroundPrompt, skipComposite, allowExtraChars}
    │  GET  /api/progress/:promptId   (polled every 2s, no timeout)
    │  POST /api/cancel/:promptId
    ▼
Express Server (:3001)  — server.ts
    │  POST /upload/image   upload to ComfyUI
    │  POST /prompt         queue workflow + subscribe via WebSocket
    │  GET  /history/:id    fallback completion check (every 3s)
    │  GET  /view?filename= fetch output image
    ▼
ComfyUI (:8188)  →  FLUX.1-dev img2img  →  optional bg compositing  →  base64 result
```

**Background lock compositing** (Lock Original + faithfulness > 40%): `@imgly/background-removal-node` extracts the person mask from the original photo; `sharp` composites the stylized person over the original background pixels.

**Non-lock backgrounds**: the background theme prompt is appended to the FLUX positive prompt. Denoise is floored to 0.60 so FLUX has enough strength to paint the new scene regardless of the faithfulness setting.
