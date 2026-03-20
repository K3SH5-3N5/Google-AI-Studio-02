/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Upload,
  ImageIcon,
  Download,
  RefreshCw,
  ArrowRight,
  X,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PROMPT_STYLES, DEFAULT_STYLE, type PromptStyle } from './prompts';

// Resize image before sending to server (limits payload size)
const resizeImage = (base64Str: string, maxWidth = 1024, maxHeight = 1024): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height *= maxWidth / width;
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width *= maxHeight / height;
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
  });
};

function creativityLabel(denoise: number): string {
  if (denoise < 0.5) return 'Faithful';
  if (denoise < 0.65) return 'Balanced';
  return 'Creative';
}

function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export default function App() {
  const [originalImage, setOriginalImage]     = useState<string | null>(null);
  const [originalFileName, setOriginalFileName] = useState<string>('anime-portrait');
  const [transformedImage, setTransformedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing]       = useState(false);
  const [error, setError]                     = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle]     = useState<PromptStyle>(DEFAULT_STYLE);
  const [denoise, setDenoise]                 = useState<number>(0.55);
  const [progress, setProgress]               = useState<{ pct: number; step: number; maxSteps: number; nodeLabel: string; elapsedMs: number } | null>(null);
  const [completedIn, setCompletedIn]         = useState<number | null>(null);

  const fileInputRef  = useRef<HTMLInputElement>(null);
  const cancelledRef  = useRef(false);
  const promptIdRef   = useRef<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileName = file.name.split('.').slice(0, -1).join('.') || 'anime-portrait';
      setOriginalFileName(fileName);
      const reader = new FileReader();
      reader.onloadend = () => {
        setOriginalImage(reader.result as string);
        setTransformedImage(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const transformImage = async () => {
    if (!originalImage) return;

    setIsProcessing(true);
    setError(null);
    setProgress(null);
    setCompletedIn(null);
    cancelledRef.current = false;

    try {
      const resizedBase64 = await resizeImage(originalImage);
      const base64Data    = resizedBase64.split(',')[1];
      const mimeType      = resizedBase64.split(';')[0].split(':')[1];

      // Step 1 — queue the job, get promptId immediately
      const queueRes = await fetch('/api/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64Data, mimeType, prompt: selectedStyle.prompt, denoise }),
      });
      if (!queueRes.ok) {
        const body = await queueRes.json().catch(() => ({ error: `Server error ${queueRes.status}` }));
        throw new Error(body.error ?? `Queue failed: ${queueRes.status}`);
      }
      const { promptId } = await queueRes.json() as { promptId: string };
      promptIdRef.current = promptId;

      // Step 2 — poll until done or user cancels (no hard timeout)
      while (!cancelledRef.current) {
        await new Promise(r => setTimeout(r, 2000));

        if (cancelledRef.current) break;

        const progRes = await fetch(`/api/progress/${promptId}`);
        if (!progRes.ok) continue;

        const prog = await progRes.json() as {
          pct: number; step: number; maxSteps: number; nodeLabel: string; elapsedMs: number;
          done: boolean; error?: string; imageBase64?: string; imageMime?: string;
        };

        setProgress({ pct: prog.pct, step: prog.step, maxSteps: prog.maxSteps, nodeLabel: prog.nodeLabel, elapsedMs: prog.elapsedMs });

        if (prog.error) throw new Error(prog.error);

        if (prog.done && prog.imageBase64) {
          setCompletedIn(prog.elapsedMs);
          setTransformedImage(`data:${prog.imageMime};base64,${prog.imageBase64}`);
          promptIdRef.current = null;
          return;
        }
      }
    } catch (err: any) {
      console.error('Transformation error:', err);
      setError(err.message || 'Failed to transform image. Please try again.');
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const downloadImage = () => {
    if (!transformedImage) return;
    const link = document.createElement('a');
    link.href = transformedImage;
    link.download = `${originalFileName}_${selectedStyle.name.replace(/\s+/g, '-')}_anime.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const reset = () => {
    setOriginalImage(null);
    setTransformedImage(null);
    setError(null);
    setCompletedIn(null);
  };

  return (
    <div className="min-h-screen bg-paper text-ink selection:bg-accent selection:text-white">
      {/* Hero */}
      <header className="relative h-[60vh] flex flex-col justify-center items-center overflow-hidden border-b border-ink/10 px-6">
        <div className="absolute inset-0 opacity-5 pointer-events-none">
          <div className="grid grid-cols-12 h-full">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="border-r border-ink h-full" />
            ))}
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 text-center"
        >
          <span className="font-mono text-xs uppercase tracking-[0.2em] mb-4 block opacity-60">
            Next-Gen AI Portrait Studio
          </span>
          <h1 className="font-display text-[12vw] md:text-[8vw] leading-[0.85] uppercase animate-slam">
            Anime<br />
            <span className="text-accent">Portrait</span>
          </h1>
          <p className="mt-6 max-w-md mx-auto text-sm md:text-base opacity-70 font-light leading-relaxed">
            Transform your reality into a cinematic masterpiece.
            Powered by FLUX.1-dev via ComfyUI.
          </p>
        </motion.div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">

          {/* Upload Section */}
          <section className="space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl uppercase">01. Upload</h2>
              {originalImage && (
                <button
                  onClick={reset}
                  className="text-xs font-mono uppercase tracking-wider flex items-center gap-2 hover:text-accent transition-colors"
                >
                  <X size={14} /> Clear
                </button>
              )}
            </div>

            {!originalImage ? (
              <motion.div
                whileHover={{ scale: 0.99 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => fileInputRef.current?.click()}
                className="aspect-[4/5] border-2 border-dashed border-ink/20 rounded-3xl flex flex-col items-center justify-center cursor-pointer hover:border-accent/50 hover:bg-accent/[0.02] transition-all group relative overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-accent/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative z-10 flex flex-col items-center text-center p-8">
                  <div className="w-16 h-16 rounded-full bg-ink/5 flex items-center justify-center mb-6 group-hover:bg-accent group-hover:text-white transition-colors">
                    <Upload size={24} />
                  </div>
                  <p className="font-semibold text-lg mb-2">Drop your photo here</p>
                  <p className="text-sm opacity-50">or click to browse from your device</p>
                  <p className="mt-8 font-mono text-[10px] uppercase tracking-widest opacity-30">
                    Supports JPG, PNG, WEBP
                  </p>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageUpload}
                  accept="image/*"
                  className="hidden"
                />
              </motion.div>
            ) : (
              <div className="space-y-6">
                {/* Image preview */}
                <div className="aspect-[4/5] rounded-3xl overflow-hidden border border-ink/10 shadow-2xl relative group">
                  <img
                    src={originalImage}
                    alt="Original"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-white text-ink px-6 py-3 rounded-full font-semibold flex items-center gap-2 hover:bg-accent hover:text-white transition-all"
                    >
                      <RefreshCw size={18} /> Change Photo
                    </button>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept="image/*"
                    className="hidden"
                  />
                </div>

                {/* Style selector */}
                <div className="space-y-3">
                  <h3 className="font-mono text-xs uppercase tracking-widest opacity-50">Style</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
                    {PROMPT_STYLES.map((style) => (
                      <button
                        key={style.id}
                        onClick={() => setSelectedStyle(style)}
                        className={`flex-shrink-0 snap-start w-32 p-3 rounded-2xl border-2 text-left transition-all ${
                          selectedStyle.id === style.id
                            ? 'border-accent bg-accent/5'
                            : 'border-ink/10 hover:border-ink/30'
                        }`}
                      >
                        <span className="text-2xl block mb-2">{style.icon}</span>
                        <p className="font-semibold text-xs leading-tight mb-1">{style.name}</p>
                        <p className="text-[10px] opacity-50 leading-tight line-clamp-2">
                          {style.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Creativity slider */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-mono text-xs uppercase tracking-widest opacity-50">
                      Creativity
                    </h3>
                    <span className="font-mono text-xs font-medium text-accent">
                      {creativityLabel(denoise)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={0.75}
                    step={0.01}
                    value={denoise}
                    onChange={(e) => setDenoise(parseFloat(e.target.value))}
                    className="w-full accent-accent"
                  />
                  <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider opacity-30">
                    <span>Faithful</span>
                    <span>Balanced</span>
                    <span>Creative</span>
                  </div>
                </div>

                {/* Transform button */}
                {!transformedImage && !isProcessing && (
                  <button
                    onClick={transformImage}
                    className="w-full bg-ink text-white py-6 rounded-2xl font-display text-xl uppercase tracking-wider flex items-center justify-center gap-3 hover:bg-accent transition-colors group"
                  >
                    Transform Now <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Result Section */}
          <section className="space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl uppercase">02. Result</h2>
              {transformedImage && (
                <button
                  onClick={downloadImage}
                  className="text-xs font-mono uppercase tracking-wider flex items-center gap-2 hover:text-accent transition-colors"
                >
                  <Download size={14} /> Save Result
                </button>
              )}
            </div>

            <div className="aspect-[4/5] rounded-3xl overflow-hidden border border-ink/10 bg-ink/[0.02] relative flex items-center justify-center">
              <AnimatePresence mode="wait">
                {isProcessing ? (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center text-center p-8 w-full"
                  >
                    <div className="relative mb-8">
                      <Loader2 size={48} className="animate-spin text-accent" />
                      <motion.div
                        animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                        transition={{ repeat: Infinity, duration: 2 }}
                        className="absolute inset-0 bg-accent/20 blur-2xl rounded-full"
                      />
                    </div>

                    <p className="font-mono text-xs uppercase tracking-widest mb-2 opacity-50">
                      Processing
                    </p>
                    <p className="text-base font-semibold mb-6 h-6">
                      {progress?.nodeLabel ?? 'Queuing...'}
                    </p>

                    {/* Progress bar */}
                    <div className="w-full max-w-xs space-y-2">
                      <div className="w-full h-2 bg-ink/10 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-accent rounded-full"
                          animate={{ width: `${progress?.pct ?? 0}%` }}
                          transition={{ duration: 0.4, ease: 'easeOut' }}
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider opacity-40">
                        <span>
                          {progress && progress.maxSteps > 0
                            ? `Step ${progress.step} / ${progress.maxSteps}`
                            : 'Waiting...'}
                        </span>
                        <span>{progress?.pct ?? 0}%</span>
                      </div>
                        {progress && progress.elapsedMs > 0 && (
                        <p className="text-center font-mono text-[10px] uppercase tracking-wider opacity-30">
                          {formatElapsed(progress.elapsedMs)} elapsed
                        </p>
                      )}
                    </div>

                    <button
                      onClick={async () => {
                        cancelledRef.current = true;
                        if (promptIdRef.current) {
                          await fetch(`/api/cancel/${promptIdRef.current}`, { method: 'POST' }).catch(() => {});
                          promptIdRef.current = null;
                        }
                        setIsProcessing(false);
                        setProgress(null);
                      }}
                      className="mt-6 text-xs font-mono uppercase tracking-wider opacity-40 hover:opacity-100 hover:text-red-500 transition-all flex items-center gap-1"
                    >
                      <X size={12} /> Cancel
                    </button>
                  </motion.div>
                ) : transformedImage ? (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full h-full"
                  >
                    <img
                      src={transformedImage}
                      alt="Transformed"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </motion.div>
                ) : error ? (
                  <motion.div
                    key="error"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center p-8"
                  >
                    <div className="w-16 h-16 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-6">
                      <X size={24} />
                    </div>
                    <p className="font-semibold text-red-500 mb-2">Something went wrong</p>
                    <p className="text-sm opacity-50 mb-6">{error}</p>
                    <button
                      onClick={transformImage}
                      className="text-xs font-mono uppercase tracking-wider border border-ink/10 px-6 py-3 rounded-full hover:bg-ink hover:text-white transition-all"
                    >
                      Try Again
                    </button>
                  </motion.div>
                ) : (
                  <div className="text-center p-8 opacity-20">
                    <ImageIcon size={64} className="mx-auto mb-6" />
                    <p className="font-display text-xl uppercase">
                      Your masterpiece<br />will appear here
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>

            {transformedImage && (
              <div className="space-y-4">
                {completedIn !== null && (
                  <p className="text-center font-mono text-xs uppercase tracking-widest opacity-40">
                    Completed in {formatElapsed(completedIn)}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => {
                      setTransformedImage(null);
                      transformImage();
                    }}
                    className="bg-ink/5 py-4 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-ink hover:text-white transition-all"
                  >
                    <RefreshCw size={18} /> Regenerate
                  </button>
                  <button
                    onClick={downloadImage}
                    className="bg-accent text-white py-4 rounded-xl font-semibold flex items-center justify-center gap-2 hover:bg-accent/90 transition-all shadow-lg shadow-accent/20"
                  >
                    <Download size={18} /> Download
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-ink/10 py-20 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-12">
          <div>
            <h3 className="font-display text-2xl uppercase mb-4">Anime Portrait Studio</h3>
            <p className="text-sm opacity-50 max-w-sm">
              An experimental AI tool for creative expression.
              Transforming reality through the lens of animation.
            </p>
          </div>
          <div className="flex gap-8">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest opacity-30">Technology</p>
              <p className="text-sm font-semibold">FLUX.1-dev via ComfyUI</p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest opacity-30">Aesthetic</p>
              <p className="text-sm font-semibold">{selectedStyle.name}</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
