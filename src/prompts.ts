export interface PromptStyle {
  id: string;
  name: string;
  icon: string;
  description: string;
  prompt: string;
  faceLinesSuffix: string; // appended when faithfulness >= 80 (face-lines mode)
}

export interface BackgroundTheme {
  id: string;
  name: string;
  icon: string;
  prompt: string; // appended to style prompt; empty = original background
}

// Injected into every prompt:
// - Locks the background to the original photo
// - Prevents anatomy artifacts (fingers, limbs)
// - Focuses stylization on faces, skin, hair, clothing only
const BASE =
  "photorealistic original background completely unchanged and unaltered, " +
  //"original background completely unchanged and unaltered, " +
  "apply anime stylization ONLY to the real human people — faces, skin, hair, and clothing, " +
  "do not modify walls, floors, furniture, objects, or any non-human elements, " +
  "preserve exact subject positions and proportions, " +
  "real human beings with complete visible heads and natural faces, " +
  "not dolls not figurines not mannequins not toys not puppets, " +
  "correct human anatomy, exactly five fingers on each hand, natural hand structure, " +
  "no extra limbs, no distorted body parts, ";

export const PROMPT_STYLES: PromptStyle[] = [
  {
    id: "spider-verse",
    name: "Spider-Verse",
    icon: "🕷️",
    description: "Cel-shaded American comic book anime",
    prompt:
      BASE +
      "Sony Pictures Spider-Man Into the Spider-Verse American animation style, " +
      "Western comic book character aesthetic NOT Chinese donghua NOT East Asian anime, " +
      "bold cel-shaded skin tones, clean American comic ink outlines on people, " +
      "vibrant saturated clothing colors, Miles Morales animation aesthetic, " +
      "cinematic rim lighting on faces, sharp expressive Western cartoon eyes, " +
      "detailed hair with ink stroke shading, smooth skin with flat cel shading",
    faceLinesSuffix:
      "subtle American comic ink contour lines on face and jaw, " +
      "cel-shading edge lines on skin and hair, sharp ink outlines around eyes, " +
      "halftone dot shading on cheeks, minimal stylization preserving likeness",
  },
  {
    id: "ghibli",
    name: "Studio Ghibli",
    icon: "🌿",
    description: "Soft painterly Japanese Ghibli charm",
    prompt:
      BASE +
      "Studio Ghibli Japanese animation style on people only, " +
      "Hayao Miyazaki character design, soft warm skin tones, " +
      "rounded gentle facial features, large expressive Ghibli eyes, " +
      "clean delicate ink linework on faces and clothing, " +
      "soft watercolor skin shading, hand-painted hair strands, " +
      "natural fabric texture on clothing, dappled warm lighting on faces",
    faceLinesSuffix:
      "delicate Ghibli ink contour lines on face and eyelids, " +
      "soft watercolor blush on cheeks, Miyazaki style rounded eye highlights, " +
      "gentle cel-shading on nose and chin, minimal face stylization preserving likeness",
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    icon: "⚡",
    description: "Neon-lit dystopian anime faces",
    prompt:
      BASE +
      "cyberpunk anime character style on people only, " +
      "Ghost in the Shell and Akira aesthetic NOT Chinese animation, " +
      "neon cyan and magenta rim lighting on skin and faces, " +
      "sharp angular facial linework, glowing bioluminescent skin accents, " +
      "futuristic clothing with tech overlays, high-contrast cel shading on faces, " +
      "dramatic under-lighting, sharp ink outlines on people, detailed eyes with pupil glow",
    faceLinesSuffix:
      "thin neon cyan outline on facial contours and jaw, " +
      "subtle glowing rim light on cheekbones, sharp ink lines on eyelids, " +
      "minimal holographic sheen on skin, preserving facial likeness",
  },
  {
    id: "shonen",
    name: "Shonen Battle",
    icon: "🔥",
    description: "Bold Naruto / Dragon Ball heroic style",
    prompt:
      BASE +
      "shonen manga anime character style on people only, " +
      "Naruto and Dragon Ball Z Japanese animation aesthetic, " +
      "bold thick ink outlines on faces and clothing, " +
      "vibrant saturated skin and clothing colors, intense heroic facial expressions, " +
      "dramatic power lighting on faces, clean flat cel shading on skin and fabric, " +
      "expressive sharp eyes with strong highlights, detailed spiky hair with ink strokes, " +
      "strong jawline and heroic proportions on faces",
    faceLinesSuffix:
      "bold ink contour lines on face and jawline, " +
      "shonen manga style sharp eye highlights and ink outlines on eyelids, " +
      "dramatic shading on nose and cheekbones, preserving facial likeness",
  },
  {
    id: "stranger-things",
    name: "Stranger Things",
    icon: "🔦",
    description: "Dark 80s supernatural horror anime",
    prompt:
      BASE +
      "Stranger Things Netflix 80s supernatural horror anime style on people only, " +
      "NOT Chinese animation NOT donghua, " +
      "dark moody atmospheric cel shading on faces and skin, " +
      "dramatic chiaroscuro lighting with deep shadows on faces, " +
      "neon red and electric blue rim lighting on skin and hair, " +
      "eerie desaturated cool skin tones with supernatural highlights, " +
      "retro 80s anime character aesthetic, detailed expressive wide eyes with dramatic shadow, " +
      "sharp ink outlines on people, cinematic dark horror lighting on faces and clothing",
    faceLinesSuffix:
      "dark ink contour lines on face with deep chiaroscuro shadow shading, " +
      "eerie neon red rim light on jaw and cheekbones, subtle supernatural glow on eyes, " +
      "retro 80s anime face linework, preserving facial likeness",
  },
  {
    id: "watercolor",
    name: "Watercolor",
    icon: "🎨",
    description: "Dreamy watercolor washes on people",
    prompt:
      BASE +
      "watercolor illustration anime style on people only, " +
      "soft translucent watercolor washes on skin and faces, " +
      "delicate pencil sketch ink outlines on people, " +
      "muted warm pastel skin tones with soft color gradients, " +
      "dreamy soft lighting on faces, loose gestural hair painting, " +
      "gentle watercolor bleed on clothing edges, " +
      "European watercolor illustration aesthetic NOT Chinese ink painting",
    faceLinesSuffix:
      "delicate pencil sketch outline on facial features, " +
      "soft watercolor wash on cheeks and eyelids, loose gestural eyebrow strokes, " +
      "gentle color bleed at face edges, preserving facial likeness",
  },
];

export const DEFAULT_STYLE = PROMPT_STYLES[0];

export const BACKGROUND_THEMES: BackgroundTheme[] = [
  { id: "lock", name: "Lock Original", icon: "🔒", prompt: "" },
  {
    id: "studio",
    name: "Studio",
    icon: "💡",
    prompt:
      "clean studio backdrop with soft gradient lighting, neutral background",
  },
  {
    id: "nature",
    name: "Nature",
    icon: "🌿",
    prompt:
      "lush green nature forest background with soft bokeh depth of field",
  },
  {
    id: "city-night",
    name: "City Night",
    icon: "🌃",
    prompt: "neon city night skyline background with bokeh light orbs",
  },
  {
    id: "anime-scene",
    name: "Anime Scene",
    icon: "🌸",
    prompt: "Japanese anime school background with sakura petals and warm sky",
  },
  {
    id: "stranger-things-80s",
    name: "Stranger Things",
    icon: "🔦",
    prompt:
      "1980s Hawkins Indiana suburban neighborhood at twilight with vintage bicycles and retro warm street lighting, nostalgic 80s atmosphere with misty forest in the background",
  },
  { id: "custom", name: "Custom", icon: "✏️", prompt: "" },
];
