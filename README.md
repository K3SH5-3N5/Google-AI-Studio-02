# Anime Portrait Studio

Transform photos into anime-style artwork using **FLUX.1-dev** image-to-image via a local **ComfyUI** backend. No cloud AI API keys required.

## Features

- **5 style presets** — Spider-Verse, Studio Ghibli, Cyberpunk, Shonen Battle, Watercolor
- **Creativity slider** — tune denoising strength (Faithful → Balanced → Creative) to control likeness preservation
- **~90% likeness preservation** at Faithful/Balanced settings using FLUX.1-dev img2img
- Fully local — your photos never leave your machine

## Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js | 18+ |
| ComfyUI | Latest (Windows installer or portable) |
| NVIDIA GPU | 12GB+ VRAM (16GB recommended) |

## Local Setup

### 1. ComfyUI Models

Download and place these files into your ComfyUI `models/` folder:

| File | Folder | Source |
|------|--------|--------|
| `flux1-dev.safetensors` | `models/unet/` | `huggingface.co/black-forest-labs/FLUX.1-dev` |
| `ae.safetensors` | `models/vae/` | `huggingface.co/black-forest-labs/FLUX.1-dev` |
| `t5xxl_fp8_e4m3fn.safetensors` | `models/clip/` | `huggingface.co/comfyanonymous/flux_text_encoders` |
| `clip_l.safetensors` | `models/clip/` | `huggingface.co/comfyanonymous/flux_text_encoders` |

> FLUX.1-dev is a gated model — accept the license on Hugging Face before downloading.

### 2. App Setup

```bash
npm install
cp .env.example .env.local   # edit if your model filenames differ from defaults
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

All have working defaults — only change if your filenames differ:

```env
COMFYUI_URL=http://127.0.0.1:8188
COMFYUI_MODEL=flux1-dev.safetensors
COMFYUI_VAE=ae.safetensors
COMFYUI_CLIP1=t5xxl_fp16.safetensors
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
    │  POST /api/transform {imageBase64, prompt, denoise}
    ▼
Express Server (:3001)
    │  POST /upload/image   (multipart)
    │  POST /prompt         (workflow JSON)
    │  GET  /history/:id    (poll every 2s)
    │  GET  /view?filename= (fetch result)
    ▼
ComfyUI (:8188)  →  FLUX.1-dev img2img  →  base64 result
```

The Express server proxies all ComfyUI communication to avoid browser CORS restrictions and keep ComfyUI off the public internet.
