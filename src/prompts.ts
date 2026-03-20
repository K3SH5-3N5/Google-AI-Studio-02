export interface PromptStyle {
  id: string;
  name: string;
  icon: string;
  description: string;
  prompt: string;
}

// Injected into every prompt:
// - Locks the background to the original photo
// - Prevents anatomy artifacts (fingers, limbs)
// - Focuses stylization on faces, skin, hair, clothing only
const BASE =
  'photorealistic original background completely unchanged and unaltered, ' +
  'apply anime stylization ONLY to the people — faces, skin, hair, and clothing, ' +
  'do not modify walls, floors, furniture, objects, or any non-human elements, ' +
  'preserve exact subject positions and proportions, ' +
  'correct human anatomy, exactly five fingers on each hand, natural hand structure, ' +
  'no extra limbs, no distorted body parts, ';

export const PROMPT_STYLES: PromptStyle[] = [
  {
    id: 'spider-verse',
    name: 'Spider-Verse',
    icon: '🕷️',
    description: 'Cel-shaded American comic book anime',
    prompt:
      BASE +
      'Sony Pictures Spider-Man Into the Spider-Verse American animation style, ' +
      'Western comic book character aesthetic NOT Chinese donghua NOT East Asian anime, ' +
      'bold cel-shaded skin tones, clean American comic ink outlines on people, ' +
      'vibrant saturated clothing colors, Miles Morales animation aesthetic, ' +
      'cinematic rim lighting on faces, sharp expressive Western cartoon eyes, ' +
      'detailed hair with ink stroke shading, smooth skin with flat cel shading',
  },
  {
    id: 'ghibli',
    name: 'Studio Ghibli',
    icon: '🌿',
    description: 'Soft painterly Japanese Ghibli charm',
    prompt:
      BASE +
      'Studio Ghibli Japanese animation style on people only, ' +
      'Hayao Miyazaki character design, soft warm skin tones, ' +
      'rounded gentle facial features, large expressive Ghibli eyes, ' +
      'clean delicate ink linework on faces and clothing, ' +
      'soft watercolor skin shading, hand-painted hair strands, ' +
      'natural fabric texture on clothing, dappled warm lighting on faces',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    icon: '⚡',
    description: 'Neon-lit dystopian anime faces',
    prompt:
      BASE +
      'cyberpunk anime character style on people only, ' +
      'Ghost in the Shell and Akira aesthetic NOT Chinese animation, ' +
      'neon cyan and magenta rim lighting on skin and faces, ' +
      'sharp angular facial linework, glowing bioluminescent skin accents, ' +
      'futuristic clothing with tech overlays, high-contrast cel shading on faces, ' +
      'dramatic under-lighting, sharp ink outlines on people, detailed eyes with pupil glow',
  },
  {
    id: 'shonen',
    name: 'Shonen Battle',
    icon: '🔥',
    description: 'Bold Naruto / Dragon Ball heroic style',
    prompt:
      BASE +
      'shonen manga anime character style on people only, ' +
      'Naruto and Dragon Ball Z Japanese animation aesthetic, ' +
      'bold thick ink outlines on faces and clothing, ' +
      'vibrant saturated skin and clothing colors, intense heroic facial expressions, ' +
      'dramatic power lighting on faces, clean flat cel shading on skin and fabric, ' +
      'expressive sharp eyes with strong highlights, detailed spiky hair with ink strokes, ' +
      'strong jawline and heroic proportions on faces',
  },
  {
    id: 'watercolor',
    name: 'Watercolor',
    icon: '🎨',
    description: 'Dreamy watercolor washes on people',
    prompt:
      BASE +
      'watercolor illustration anime style on people only, ' +
      'soft translucent watercolor washes on skin and faces, ' +
      'delicate pencil sketch ink outlines on people, ' +
      'muted warm pastel skin tones with soft color gradients, ' +
      'dreamy soft lighting on faces, loose gestural hair painting, ' +
      'gentle watercolor bleed on clothing edges, ' +
      'European watercolor illustration aesthetic NOT Chinese ink painting',
  },
];

export const DEFAULT_STYLE = PROMPT_STYLES[0];
