import express from 'express';
import dotenv from 'dotenv';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

// Lazy-loaded to avoid WASM init errors crashing the queue endpoint
let removeBackground: typeof import('@imgly/background-removal-node').removeBackground | null = null;
async function getBgRemoval() {
  if (!removeBackground) {
    const mod = await import('@imgly/background-removal-node');
    removeBackground = mod.removeBackground;
  }
  return removeBackground;
}

dotenv.config({ path: '.env.local' });

const app = express();
app.use(express.json({ limit: '20mb' }));

const COMFYUI_URL = process.env.COMFYUI_URL  ?? 'http://127.0.0.1:8188';
const COMFYUI_WS  = COMFYUI_URL.replace(/^http/, 'ws');
const MODEL       = process.env.COMFYUI_MODEL ?? 'flux1-dev.safetensors';
const VAE         = process.env.COMFYUI_VAE   ?? 'ae.safetensors';
const CLIP1       = process.env.COMFYUI_CLIP1 ?? 't5xxl_fp8_e4m3fn.safetensors';
const CLIP2       = process.env.COMFYUI_CLIP2 ?? 'clip_l.safetensors';

// ─── Progress store ───────────────────────────────────────────────────────────

interface ProgressState {
  startedAt: number;
  originalBase64: string; // resized source image — needed for bg compositing
  originalMime: string;
  skipComposite: boolean; // skip bg lock when creative mode or non-lock theme
  step: number;
  maxSteps: number;
  nodeLabel: string;
  pct: number;
  done: boolean;
  error?: string;
  imageBase64?: string;
  imageMime?: string;
}

const progressStore = new Map<string, ProgressState>();

function scheduleCleanup(promptId: string) {
  setTimeout(() => progressStore.delete(promptId), 15 * 60 * 1000);
}

const NODE_LABELS: Record<string, string> = {
  '1':  'Loading FLUX model...',
  '2':  'Loading text encoders...',
  '3':  'Loading VAE...',
  '4':  'Loading image...',
  '5':  'Encoding image to latents...',
  '6':  'Encoding prompt...',
  '6b': 'Encoding prompt...',
  '7':  'Applying guidance...',
  '8':  'Sampling...',
  '9':  'Decoding image...',
  '10': 'Saving...',
};

// ─── Workflow builder ─────────────────────────────────────────────────────────

const NEG_BASE =
  'extra fingers, missing fingers, deformed hands, mutated hands, too many fingers, fused fingers, ' +
  'poorly drawn hands, malformed limbs, disfigured, distorted face, altered background, changed background, ' +
  'modified scenery, Chinese text, Japanese text, Korean text, watermark, signature, logo, ' +
  'doll, dolls, figurine, mannequin, puppet, toy, action figure, plastic figure, headless, ' +
  'decapitated, missing head, no head, truncated head, cropped head, faceless';

const NEG_CHARS =
  'extra person, additional people, new characters, added strangers, unexpected figures, ' +
  'added children, added partner, added crowd, people added to background';

function buildWorkflow(uploadedFilename: string, prompt: string, denoise: number, allowExtraChars = false, gender: 'auto' | 'male' | 'female' = 'auto') {
  const genderPos: Record<string, string> = {
    male:   'masculine male man character, strong male facial features, male face',
    female: 'feminine female woman character, delicate female facial features, female face',
  };
  const genderNeg: Record<string, string> = {
    male:   'female, woman, girl, feminine face, feminine features',
    female: 'male, man, boy, masculine face, masculine features',
  };

  const positivePrompt = gender !== 'auto' ? `${prompt}, ${genderPos[gender]}` : prompt;
  const negChars       = allowExtraChars ? '' : `, ${NEG_CHARS}`;
  const negGender      = gender !== 'auto' ? `, ${genderNeg[gender]}` : '';
  const negativePrompt = `${NEG_BASE}${negChars}${negGender}`;

  return {
    '1':  { class_type: 'UNETLoader',     inputs: { unet_name: MODEL, weight_dtype: 'fp8_e4m3fn' } },
    '2':  { class_type: 'DualCLIPLoader', inputs: { clip_name1: CLIP1, clip_name2: CLIP2, type: 'flux' } },
    '3':  { class_type: 'VAELoader',      inputs: { vae_name: VAE } },
    '4':  { class_type: 'LoadImage',      inputs: { image: uploadedFilename } },
    '5':  { class_type: 'VAEEncode',      inputs: { pixels: ['4', 0], vae: ['3', 0] } },
    '6':  { class_type: 'CLIPTextEncode', inputs: { text: positivePrompt, clip: ['2', 0] } },
    '6b': { class_type: 'CLIPTextEncode', inputs: { text: negativePrompt, clip: ['2', 0] } },
    '7':  { class_type: 'FluxGuidance',   inputs: { conditioning: ['6', 0], guidance: 3.5 } },
    '8':  {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0], positive: ['7', 0], negative: ['6b', 0], latent_image: ['5', 0],
        seed: Math.floor(Math.random() * 2 ** 32),
        steps: 20, cfg: 1.0, sampler_name: 'euler', scheduler: 'simple', denoise,
      },
    },
    '9':  { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    '10': { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: 'flux_img2img' } },
  };
}

// ─── Image helpers ────────────────────────────────────────────────────────────

async function uploadImage(imageBase64: string, mimeType: string): Promise<string> {
  const buffer = Buffer.from(imageBase64, 'base64');
  const ext = mimeType === 'image/png' ? 'png' : 'jpeg';
  const formData = new FormData();
  formData.append('image', new Blob([buffer], { type: mimeType }), `upload_${Date.now()}.${ext}`);
  formData.append('overwrite', 'true');
  const res = await fetch(`${COMFYUI_URL}/upload/image`, { method: 'POST', body: formData });
  if (!res.ok) throw new Error(`ComfyUI upload failed: ${res.status}`);
  return (await res.json() as { name: string }).name;
}

async function queueWorkflow(workflow: object, clientId: string): Promise<string> {
  const res = await fetch(`${COMFYUI_URL}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow, client_id: clientId }), // ← same clientId as WS
  });
  if (!res.ok) throw new Error(`ComfyUI queue failed: ${res.status}`);
  return (await res.json() as { prompt_id: string }).prompt_id;
}

async function fetchResultImage(promptId: string): Promise<{ imageBase64: string; imageMime: string }> {
  const hist = await (await fetch(`${COMFYUI_URL}/history/${promptId}`)).json() as Record<string, any>;
  const outputs = hist[promptId]?.outputs ?? {};
  for (const nodeId of Object.keys(outputs)) {
    const images = outputs[nodeId]?.images;
    if (images?.length) {
      const img = images[0];
      const viewUrl = `${COMFYUI_URL}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder ?? '')}&type=${img.type ?? 'output'}`;
      const viewRes = await fetch(viewUrl);
      if (!viewRes.ok) throw new Error(`Failed to fetch output image: ${viewRes.status}`);
      return {
        imageBase64: Buffer.from(await viewRes.arrayBuffer()).toString('base64'),
        imageMime:   viewRes.headers.get('content-type') ?? 'image/png',
      };
    }
  }
  throw new Error('No output image found in ComfyUI history');
}

// ─── Background lock compositing ──────────────────────────────────────────────
// 1. Remove background from original → get person alpha mask
// 2. Composite: stylized foreground (masked) over original background

async function compositeBackground(
  originalBase64: string,
  originalMime: string,
  stylizedBase64: string,
): Promise<{ imageBase64: string; imageMime: string }> {
  const originalBuf = Buffer.from(originalBase64, 'base64');
  const stylizedBuf = Buffer.from(stylizedBase64, 'base64');

  // Get dimensions from stylized output (FLUX output size)
  const { width, height } = await sharp(stylizedBuf).metadata();
  if (!width || !height) throw new Error('Could not read stylized image dimensions');

  // Resize original to match FLUX output dimensions for compositing
  const originalResized = await sharp(originalBuf)
    .resize(width, height, { fit: 'fill' })
    .png()
    .toBuffer();

  // Run background removal on the resized original → transparent PNG
  // First run downloads the model (~4MB for u2netp) — cached after that
  const arrayBuf = originalResized.buffer.slice(
    originalResized.byteOffset,
    originalResized.byteOffset + originalResized.byteLength,
  );
  const removeBg = await getBgRemoval();
  const bgRemovedBlob = await removeBg(arrayBuf, {
    model: 'small', // downloads ~4MB model on first use, cached after
    output: { format: 'image/png' },
  });
  const bgRemovedBuf = Buffer.from(await bgRemovedBlob.arrayBuffer());

  // Extract the alpha channel (person mask: 255 = person, 0 = background)
  const { data: maskData, info } = await sharp(bgRemovedBuf)
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Apply mask as alpha to the stylized image
  const stylizedWithAlpha = await sharp(stylizedBuf)
    .resize(width, height, { fit: 'fill' })
    .joinChannel(maskData, { raw: { width: info.width, height: info.height, channels: 1 } })
    .png()
    .toBuffer();

  // Composite: stylized person over original background
  const composited = await sharp(originalResized)
    .composite([{ input: stylizedWithAlpha, blend: 'over' }])
    .png()
    .toBuffer();

  return {
    imageBase64: composited.toString('base64'),
    imageMime:   'image/png',
  };
}

// ─── Job completion ───────────────────────────────────────────────────────────

async function completeJob(state: ProgressState, promptId: string, ws?: WebSocket) {
  try {
    const { imageBase64: stylizedBase64 } = await fetchResultImage(promptId);

    let finalBase64 = stylizedBase64;
    let finalMime   = 'image/png';

    if (state.skipComposite) {
      console.log(`[${promptId}] background composite skipped (creative mode or custom theme)`);
    } else {
      // Background lock: composite stylized foreground over original background
      state.nodeLabel = 'Locking background...';
      try {
        const composited = await compositeBackground(state.originalBase64, state.originalMime, stylizedBase64);
        finalBase64 = composited.imageBase64;
        finalMime   = composited.imageMime;
        console.log(`[${promptId}] background composite complete`);
      } catch (compErr: any) {
        console.warn(`[${promptId}] background composite failed, returning raw result: ${compErr.message}`);
      }
    }

    state.imageBase64 = finalBase64;
    state.imageMime   = finalMime;
    state.pct         = 100;
    state.nodeLabel   = 'Done!';
    state.done        = true;
    console.log(`[${promptId}] completed in ${((Date.now() - state.startedAt) / 1000).toFixed(1)}s`);
  } catch (err: any) {
    state.error = err.message;
    state.done  = true;
  }
  ws?.close();
}

// ─── WebSocket + history fallback watcher ────────────────────────────────────

function watchProgress(promptId: string, clientId: string) {
  const state = progressStore.get(promptId)!;

  // --- WebSocket: real-time step/node events (same clientId as queue request) ---
  let ws: WebSocket | null = null;
  try {
    ws = new WebSocket(`${COMFYUI_WS}/ws?clientId=${clientId}`);

    ws.onmessage = async (event) => {
      if (state.done) return;
      try {
        const raw = typeof event.data === 'string' ? event.data : event.data.toString();
        const msg = JSON.parse(raw) as { type: string; data: any };

        if (msg.type === 'progress' && msg.data.prompt_id === promptId) {
          state.step      = msg.data.value;
          state.maxSteps  = msg.data.max;
          state.pct       = Math.round((msg.data.value / msg.data.max) * 100);
          state.nodeLabel = `Sampling... step ${msg.data.value} / ${msg.data.max}`;
        }

        if (msg.type === 'executing' && msg.data.prompt_id === promptId) {
          const nodeId = msg.data.node as string | null;
          if (nodeId === null) {
            await completeJob(state, promptId, ws ?? undefined);
          } else {
            state.nodeLabel = NODE_LABELS[nodeId] ?? `Processing node ${nodeId}...`;
          }
        }

        if (msg.type === 'execution_error' && msg.data.prompt_id === promptId) {
          state.error = msg.data.exception_message ?? 'ComfyUI execution error';
          state.done  = true;
          ws?.close();
        }
      } catch {
        // ignore malformed or binary (preview image) WS messages
      }
    };

    ws.onerror = () => console.warn(`[${promptId}] WS error — history fallback active`);
  } catch {
    console.warn(`[${promptId}] Could not open WebSocket — relying on history fallback`);
  }

  // --- History + queue fallback: polls every 1.5s in case WS misses completion ---
  const fallback = setInterval(async () => {
    if (state.done) { clearInterval(fallback); return; }
    try {
      // Primary check: entry in /history means ComfyUI finished (history is only written after completion)
      const hist  = await (await fetch(`${COMFYUI_URL}/history/${promptId}`)).json() as Record<string, any>;
      const entry = hist[promptId];

      if (entry) {
        clearInterval(fallback);
        if (entry?.status?.status_str === 'error') {
          state.error = `ComfyUI error: ${JSON.stringify(entry.status.messages ?? [])}`;
          state.done  = true;
          ws?.close();
        } else if (!state.done) {
          console.log(`[${promptId}] caught via history fallback`);
          await completeJob(state, promptId, ws ?? undefined);
        }
        return;
      }

      // Secondary check: if promptId is no longer in queue_running or queue_pending,
      // ComfyUI finished but history may not be written yet — retry history immediately
      const queue       = await (await fetch(`${COMFYUI_URL}/queue`)).json() as Record<string, any>;
      const running     = (queue.queue_running ?? []).flat();
      const pending     = (queue.queue_pending ?? []).flat();
      const stillQueued = [...running, ...pending].some((item: any) => item === promptId || item?.[1] === promptId);
      if (!stillQueued) {
        // Not in queue + not in history yet — ComfyUI may be writing, retry next tick
        console.log(`[${promptId}] not in queue, awaiting history write...`);
      }
    } catch { /* transient fetch error — will retry */ }
  }, 1_500);

  setTimeout(() => clearInterval(fallback), 15 * 60 * 1000);
}

// ─── Routes ───────────────────────────────────────────────────────────────────

app.post('/api/queue', async (req, res) => {
  try {
    const { imageBase64, mimeType, prompt, denoise = 0.55, backgroundPrompt = '', skipComposite = false, allowExtraChars = false, gender = 'auto' } = req.body as {
      imageBase64: string; mimeType: string; prompt: string; denoise?: number;
      backgroundPrompt?: string; skipComposite?: boolean; allowExtraChars?: boolean;
      gender?: 'auto' | 'male' | 'female';
    };
    if (!imageBase64 || !prompt) {
      res.status(400).json({ error: 'Missing imageBase64 or prompt' });
      return;
    }

    // Append background theme prompt if provided
    const fullPrompt = backgroundPrompt ? `${prompt}, ${backgroundPrompt}` : prompt;

    // clientId ties the WS subscription to this specific queue request
    const clientId = randomUUID();

    const uploadedName = await uploadImage(imageBase64, mimeType);
    const workflow     = buildWorkflow(uploadedName, fullPrompt, denoise, allowExtraChars, gender);
    const promptId     = await queueWorkflow(workflow, clientId); // ← pass clientId

    progressStore.set(promptId, {
      startedAt:      Date.now(),
      originalBase64: imageBase64,
      originalMime:   mimeType,
      skipComposite,
      step: 0, maxSteps: 20, pct: 0, nodeLabel: 'Queued...', done: false,
    });
    scheduleCleanup(promptId);
    watchProgress(promptId, clientId); // ← same clientId for WS

    console.log(`[${promptId}] queued (clientId: ${clientId})`);
    res.json({ promptId });
  } catch (err: any) {
    console.error('[/api/queue]', err.message);
    res.status(500).json({ error: err.message ?? 'Queue failed' });
  }
});

app.post('/api/cancel/:promptId', async (req, res) => {
  const { promptId } = req.params;
  const state = progressStore.get(promptId);

  try {
    // Stop if currently executing
    await fetch(`${COMFYUI_URL}/interrupt`, { method: 'POST' });
    // Remove from queue if still pending
    await fetch(`${COMFYUI_URL}/queue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delete: [promptId] }),
    });
  } catch (err: any) {
    console.warn(`[${promptId}] cancel request to ComfyUI failed: ${err.message}`);
  }

  if (state) {
    state.done  = true;
    state.error = 'Cancelled by user';
  }

  console.log(`[${promptId}] cancelled`);
  res.json({ ok: true });
});

app.get('/api/progress/:promptId', (req, res) => {
  const state = progressStore.get(req.params.promptId);
  if (!state) {
    res.status(404).json({ error: 'Unknown promptId — may have expired' });
    return;
  }
  res.json({
    step:        state.step,
    maxSteps:    state.maxSteps,
    pct:         state.pct,
    nodeLabel:   state.nodeLabel,
    elapsedMs:   Date.now() - state.startedAt,
    done:        state.done,
    error:       state.error,
    imageBase64: state.done && !state.error ? state.imageBase64 : undefined,
    imageMime:   state.done && !state.error ? state.imageMime   : undefined,
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = process.env.SERVER_PORT ?? 3001;
app.listen(Number(PORT), async () => {
  console.log(`Server ready → http://localhost:${PORT}  (ComfyUI: ${COMFYUI_URL})`);
  try {
    const stats    = await (await fetch(`${COMFYUI_URL}/system_stats`)).json() as any;
    const vramFree = Math.round((stats.devices?.[0]?.vram_free ?? 0) / 1024 / 1024 / 1024 * 10) / 10;
    console.log(`ComfyUI connected — VRAM free: ${vramFree}GB`);
  } catch {
    console.warn(`WARNING: ComfyUI not reachable at ${COMFYUI_URL} — make sure it is running`);
  }
});
