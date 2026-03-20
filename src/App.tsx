/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  Upload, 
  ImageIcon, 
  Download, 
  RefreshCw, 
  ArrowRight,
  X,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const DEFAULT_PROMPT = "Realistic anime style illustration, preserve the entire composition and scene layout exactly as in the original image, maintain the positions of all subjects even if they are at the edges of the frame, keep the table and background structure, cel-shaded skin tones, clean ink outlines, vibrant but natural colors, cinematic lighting, soft background depth of field, Miles Morales Spider-Verse aesthetic, high detail on facial features, sharp eyes, smooth skin with subtle shading, professional photography composition, detailed hair strands";

// Utility to resize image before sending to AI
const resizeImage = (base64Str: string, maxWidth = 768, maxHeight = 768): Promise<string> => {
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
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
  });
};

export default function App() {
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [originalFileName, setOriginalFileName] = useState<string>("anime-portrait");
  const [transformedImage, setTransformedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMessage, setLoadingMessage] = useState("");
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadingMessages = [
    "Analyzing full scene composition...",
    "Mapping subjects at frame edges...",
    "Preserving table and background layout...",
    "Applying cel-shading to all subjects...",
    "Inking clean outlines across the frame...",
    "Adjusting cinematic lighting for the scene...",
    "Rendering Spider-Verse aesthetic...",
    "Polishing facial details for everyone..."
  ];

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Get filename without extension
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
    
    let messageIndex = 0;
    const messageInterval = setInterval(() => {
      setLoadingMessage(loadingMessages[messageIndex % loadingMessages.length]);
      messageIndex++;
    }, 2000);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // Resize image to max 1024px to speed up processing
      const resizedBase64 = await resizeImage(originalImage);
      
      // Extract base64 data and mime type
      const base64Data = resizedBase64.split(',')[1];
      const mimeType = resizedBase64.split(';')[0].split(':')[1];

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType,
              },
            },
            {
              text: DEFAULT_PROMPT,
            },
          ],
        },
      });

      let foundImage = false;
      const candidates = response?.candidates;
      
      if (!candidates || candidates.length === 0) {
        throw new Error("No candidates returned from the AI model.");
      }

      const content = candidates[0]?.content;
      if (content && content.parts) {
        for (const part of content.parts) {
          if (part.inlineData) {
            const resultBase64 = part.inlineData.data;
            setTransformedImage(`data:image/png;base64,${resultBase64}`);
            foundImage = true;
            break;
          }
        }
      }

      if (!foundImage) {
        throw new Error("No image was generated. Please try again.");
      }
    } catch (err: any) {
      console.error("Transformation error:", err);
      setError(err.message || "Failed to transform image. Please try again.");
    } finally {
      clearInterval(messageInterval);
      setIsProcessing(false);
    }
  };

  const downloadImage = () => {
    if (!transformedImage) return;
    const link = document.createElement('a');
    link.href = transformedImage;
    link.download = `${originalFileName}-Spider-Verse-Anime.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const reset = () => {
    setOriginalImage(null);
    setTransformedImage(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-paper text-ink selection:bg-accent selection:text-white">
      {/* Hero Section */}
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
            Powered by Gemini 2.5 Flash Image.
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
                    className="flex flex-col items-center text-center p-8"
                  >
                    <div className="relative mb-8">
                      <Loader2 size={48} className="animate-spin text-accent" />
                      <motion.div 
                        animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                        transition={{ repeat: Infinity, duration: 2 }}
                        className="absolute inset-0 bg-accent/20 blur-2xl rounded-full"
                      />
                    </div>
                    <p className="font-mono text-xs uppercase tracking-widest mb-2 opacity-50">Processing</p>
                    <p className="text-xl font-semibold h-8">{loadingMessage}</p>
                    <p className="mt-4 text-sm opacity-40 max-w-xs">
                      This usually takes about 10-15 seconds. Great things take time.
                    </p>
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
                    <p className="font-display text-xl uppercase">Your masterpiece<br />will appear here</p>
                  </div>
                )}
              </AnimatePresence>
            </div>

            {transformedImage && (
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
              <p className="text-sm font-semibold">Gemini 2.5 Flash Image</p>
            </div>
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest opacity-30">Aesthetic</p>
              <p className="text-sm font-semibold">Spider-Verse / Anime</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
