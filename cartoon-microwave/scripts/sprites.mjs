import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const fontPath = path.join(rootDir, 'assets', 'fonts', 'Montserrat-ExtraBold.ttf');

function renderMouth(mouth, expr) {
  if (mouth === 'closed') {
    if (expr === 'sombong') return `<path d="M 232 232 Q 258 238 282 224" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>`;
    if (expr === 'marah') return `<path d="M 232 238 Q 256 226 280 238" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>`;
    if (expr === 'senang') return `<path d="M 230 226 Q 256 246 282 226" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>`;
    if (expr === 'cemas') return `<path d="M 236 236 Q 246 229 256 235 Q 266 241 276 233" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>`;
    if (expr === 'kaget') return `<ellipse cx="256" cy="233" rx="11" ry="14" fill="#3B1014" stroke="#1A1A1A" stroke-width="4.5"/>`;
    if (expr === 'ngakak') {
      return `
        <path d="M 226 224 Q 256 260 286 224 Z" fill="#8E1F2A" stroke="#1A1A1A" stroke-width="5" stroke-linejoin="round"/>
        <path d="M 233 226 Q 256 233 279 226 L 276 234 Q 256 240 236 234 Z" fill="#FFFFFF"/>
      `;
    }
    return `<path d="M 238 232 Q 256 236 274 232" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>`;
  }
  if (mouth === 'small_open') {
    return `<ellipse cx="256" cy="233" rx="10" ry="7" fill="#5A151D" stroke="#1A1A1A" stroke-width="4.5"/>`;
  }
  if (mouth === 'mid_open') {
    return `
      <ellipse cx="256" cy="234" rx="15" ry="12" fill="#7D1924" stroke="#1A1A1A" stroke-width="4.5"/>
      <ellipse cx="256" cy="241" rx="8" ry="4" fill="#E86D7A"/>
    `;
  }
  if (mouth === 'wide_open') {
    return `
      <path d="M 232 223 Q 256 262 280 223 Z" fill="#7D1924" stroke="#1A1A1A" stroke-width="5" stroke-linejoin="round"/>
      <path d="M 239 225 L 273 225 L 270 232 L 242 232 Z" fill="#FFFFFF"/>
      <ellipse cx="256" cy="242" rx="10" ry="5" fill="#E86D7A"/>
    `;
  }
  if (mouth === 'round_o') {
    return `<ellipse cx="256" cy="234" rx="11" ry="15" fill="#5A151D" stroke="#1A1A1A" stroke-width="4.5"/>`;
  }
  // smile_e
  return `
    <path d="M 232 226 Q 256 248 280 226 Z" fill="#7D1924" stroke="#1A1A1A" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M 238 228 L 274 228 L 270 235 L 242 235 Z" fill="#FFFFFF"/>
  `;
}

function renderFaceDetails(expr, mouth, blink) {
  let eyes = '';
  let brows = '';
  let extras = '';

  if (blink && expr !== 'kaget' && expr !== 'ngakak') {
    eyes = `
      <path d="M 218 192 Q 230 198 242 192" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
      <path d="M 270 192 Q 282 198 294 192" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
    `;
  } else if (expr === 'kaget') {
    eyes = `
      <circle cx="228" cy="190" r="15" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4.5"/>
      <circle cx="284" cy="190" r="15" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4.5"/>
      <circle cx="228" cy="190" r="5" fill="#1A1A1A"/>
      <circle cx="284" cy="190" r="5" fill="#1A1A1A"/>
      <circle cx="230" cy="187" r="2" fill="#FFFFFF"/>
      <circle cx="286" cy="187" r="2" fill="#FFFFFF"/>
    `;
    brows = `
      <path d="M 212 166 Q 228 154 244 166" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M 268 166 Q 284 154 300 166" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
    `;
  } else if (expr === 'ngakak') {
    eyes = `
      <path d="M 214 182 L 236 192 L 214 202" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 298 182 L 276 192 L 298 202" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    `;
    brows = `
      <path d="M 214 170 Q 228 164 242 172" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
      <path d="M 270 172 Q 284 164 298 170" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
    `;
  } else if (expr === 'sombong') {
    eyes = `
      <ellipse cx="228" cy="193" rx="10" ry="7" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <ellipse cx="284" cy="193" rx="10" ry="7" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <circle cx="230" cy="193" r="4" fill="#1A1A1A"/>
      <circle cx="286" cy="193" r="4" fill="#1A1A1A"/>
      <line x1="216" y1="188" x2="240" y2="190" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
      <line x1="272" y1="190" x2="296" y2="188" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
    `;
    brows = `
      <path d="M 216 174 Q 230 166 242 176" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M 270 178 Q 284 172 298 170" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
    `;
  } else if (expr === 'marah') {
    eyes = `
      <circle cx="228" cy="193" r="7" fill="#1A1A1A"/>
      <circle cx="284" cy="193" r="7" fill="#1A1A1A"/>
    `;
    brows = `
      <path d="M 212 172 L 244 185" fill="none" stroke="#1A1A1A" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M 300 172 L 268 185" fill="none" stroke="#1A1A1A" stroke-width="6.5" stroke-linecap="round"/>
    `;
  } else if (expr === 'cemas') {
    eyes = `
      <circle cx="228" cy="192" r="8.5" fill="#1A1A1A"/>
      <circle cx="284" cy="192" r="8.5" fill="#1A1A1A"/>
      <circle cx="231" cy="189" r="2.8" fill="#FFFFFF"/>
      <circle cx="287" cy="189" r="2.8" fill="#FFFFFF"/>
    `;
    brows = `
      <path d="M 214 178 Q 228 168 242 172" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M 270 172 Q 284 168 298 178" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
    `;
    extras = `
      <path d="M 326 155 Q 338 174 333 184 A 8 8 0 1 1 319 184 Q 314 174 326 155 Z" fill="#56CFE1" stroke="#1A1A1A" stroke-width="3.5"/>
    `;
  } else if (expr === 'senang') {
    eyes = `
      <path d="M 218 194 Q 228 181 238 194" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M 274 194 Q 284 181 294 194" fill="none" stroke="#1A1A1A" stroke-width="5.5" stroke-linecap="round"/>
    `;
    brows = `
      <path d="M 214 173 Q 228 165 242 173" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
      <path d="M 270 173 Q 284 165 298 173" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
    `;
  } else {
    // netral
    eyes = `
      <ellipse cx="228" cy="192" rx="7" ry="8.5" fill="#1A1A1A"/>
      <ellipse cx="284" cy="192" rx="7" ry="8.5" fill="#1A1A1A"/>
      <circle cx="230" cy="189" r="2.5" fill="#FFFFFF"/>
      <circle cx="286" cy="189" r="2.5" fill="#FFFFFF"/>
    `;
    brows = `
      <path d="M 216 174 Q 228 169 240 174" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
      <path d="M 272 174 Q 284 169 296 174" fill="none" stroke="#1A1A1A" stroke-width="5" stroke-linecap="round"/>
    `;
  }

  return `${eyes}${brows}${renderMouth(mouth, expr)}${extras}`;
}

function renderScientistLimbs(gesture) {
  const legs = `
    <path d="M 234 405 L 228 475 L 210 479" fill="none" stroke="#1A1A1A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 278 405 L 284 475 L 302 479" fill="none" stroke="#1A1A1A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  `;

  let arms = '';
  if (gesture === 'hold_head') {
    arms = `
      <path d="M 206 310 Q 150 280 174 205" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 310 Q 362 280 338 205" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <circle cx="174" cy="205" r="7" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <circle cx="338" cy="205" r="7" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
    `;
  } else if (gesture === 'point') {
    arms = `
      <path d="M 206 312 Q 168 355 184 382" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 310 L 385 278" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <circle cx="388" cy="277" r="7.5" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
    `;
  } else if (gesture === 'press_button') {
    arms = `
      <path d="M 206 312 Q 170 355 188 380" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 310 Q 355 315 378 292" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <rect x="368" y="274" width="24" height="36" rx="6" fill="#2B2D42" stroke="#1A1A1A" stroke-width="4"/>
      <circle cx="380" cy="288" r="6" fill="#39FF14"/>
    `;
  } else if (gesture === 'panic_wave') {
    arms = `
      <path d="M 206 305 Q 150 250 138 195" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 305 Q 362 250 374 195" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <circle cx="138" cy="195" r="7.5" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <circle cx="374" cy="195" r="7.5" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
    `;
  } else if (gesture === 'cta_stop_and_point') {
    arms = `
      <path d="M 206 308 Q 145 290 132 238" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <circle cx="132" cy="234" r="13" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4.5"/>
      <path d="M 306 310 L 384 268" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <circle cx="386" cy="267" r="7.5" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
    `;
  } else if (gesture === 'hold_spoon') {
    arms = `
      <path d="M 206 312 Q 170 355 186 382" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 312 Q 350 330 374 282" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <line x1="370" y1="295" x2="392" y2="232" stroke="#9AA5B1" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="394" cy="222" rx="11" ry="15" transform="rotate(18 394 222)" fill="#CBD5E1" stroke="#1A1A1A" stroke-width="3.5"/>
    `;
  } else {
    arms = `
      <path d="M 206 312 Q 172 356 184 384" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M 306 312 Q 340 356 328 384" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
    `;
  }

  return `${legs}${arms}`;
}

export function buildScientistSvg({ expr = 'netral', mouth = 'closed', gesture = 'idle', blink = false, dirtySauce = false }) {
  const sauceLayers = dirtySauce
    ? `
      <path d="M 192 224 Q 214 234 206 254 Q 186 250 184 234 Z" fill="#FF6B1A" opacity="0.92"/>
      <circle cx="305" cy="176" r="11" fill="#E63946" opacity="0.88"/>
      <path d="M 232 332 Q 252 342 248 368 Q 225 362 226 340 Z" fill="#FF6B1A" opacity="0.9"/>
      <circle cx="280" cy="364" r="8" fill="#E63946" opacity="0.85"/>
    `
    : '';

  const glassesTransform = dirtySauce ? 'transform="rotate(-6 256 192)"' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <g>
    ${renderScientistLimbs(gesture)}

    <!-- White outer rim for contrast -->
    <rect x="197" y="274" width="118" height="142" rx="56" fill="none" stroke="#FFFFFF" stroke-width="11" opacity="0.85"/>
    <ellipse cx="256" cy="186" rx="96" ry="88" fill="none" stroke="#FFFFFF" stroke-width="11" opacity="0.85"/>

    <!-- Bean body (Lab coat) -->
    <rect x="200" y="276" width="112" height="138" rx="54" fill="#E9F2F9" stroke="#1A1A1A" stroke-width="5.5"/>
    <path d="M 212 374 Q 256 406 300 374 L 300 390 Q 256 414 212 390 Z" fill="#D5E4F0"/>
    <!-- Coat lapel & buttons -->
    <line x1="256" y1="292" x2="256" y2="410" stroke="#9EB4C7" stroke-width="3.5"/>
    <circle cx="266" cy="330" r="4" fill="#1A1A1A"/>
    <circle cx="266" cy="362" r="4" fill="#1A1A1A"/>
    <!-- Red bowtie -->
    <polygon points="256,292 234,282 234,302" fill="#E63946" stroke="#1A1A1A" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="256,292 278,282 278,302" fill="#E63946" stroke="#1A1A1A" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="256" cy="292" r="5.5" fill="#FF5C6C" stroke="#1A1A1A" stroke-width="3"/>

    <!-- Big Round Head -->
    <ellipse cx="256" cy="186" rx="94" ry="86" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="6"/>
    <!-- Soft bottom head shading -->
    <path d="M 168 206 Q 256 266 344 206 Q 318 268 256 268 Q 194 268 168 206 Z" fill="#E6ECF2"/>

    <!-- Spiky Scientist Hair -->
    <path d="M 192 124 Q 186 86 218 102 Q 236 66 256 96 Q 282 64 294 102 Q 324 88 318 124 Q 256 106 192 124 Z" fill="#6D4C3D" stroke="#1A1A1A" stroke-width="5" stroke-linejoin="round"/>

    ${renderFaceDetails(expr, mouth, blink)}

    <!-- Round Scientist Glasses -->
    <g ${glassesTransform}>
      <circle cx="228" cy="192" r="24" fill="rgba(165, 235, 255, 0.18)" stroke="#1A1A1A" stroke-width="5"/>
      <circle cx="284" cy="192" r="24" fill="rgba(165, 235, 255, 0.18)" stroke="#1A1A1A" stroke-width="5"/>
      <line x1="252" y1="191" x2="260" y2="191" stroke="#1A1A1A" stroke-width="5"/>
      <line x1="164" y1="186" x2="204" y2="191" stroke="#1A1A1A" stroke-width="4.5"/>
      <line x1="308" y1="191" x2="348" y2="186" stroke="#1A1A1A" stroke-width="4.5"/>
      <path d="M 215 180 Q 222 175 230 177" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
      <path d="M 271 180 Q 278 175 286 177" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
    </g>

    ${sauceLayers}
  </g>
</svg>`;
}

export function buildMoleculeSvg({ expr = 'cemas', mouth = 'round_o', variant = 0 }) {
  const colors = ['#2EC4B6', '#3A86FF', '#00BBF9', '#4CC9F0'];
  const bodyColor = colors[variant % colors.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <g>
    <!-- Stick limbs -->
    <path d="M 236 400 L 230 472 L 214 476" fill="none" stroke="#1A1A1A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 276 400 L 282 472 L 298 476" fill="none" stroke="#1A1A1A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 206 310 Q 152 252 142 204" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>
    <path d="M 306 310 Q 360 252 370 204" fill="none" stroke="#1A1A1A" stroke-width="9.5" stroke-linecap="round"/>

    <!-- White rim -->
    <rect x="197" y="274" width="118" height="136" rx="55" fill="none" stroke="#FFFFFF" stroke-width="11" opacity="0.85"/>
    <ellipse cx="256" cy="192" rx="92" ry="84" fill="none" stroke="#FFFFFF" stroke-width="11" opacity="0.85"/>

    <!-- H2O Ears (Hydrogen atoms) -->
    <circle cx="172" cy="112" r="36" fill="#E0F7FA" stroke="#1A1A1A" stroke-width="5.5"/>
    <circle cx="340" cy="112" r="36" fill="#E0F7FA" stroke="#1A1A1A" stroke-width="5.5"/>

    <!-- Bean body -->
    <rect x="202" y="276" width="108" height="132" rx="52" fill="${bodyColor}" stroke="#1A1A1A" stroke-width="5.5"/>

    <!-- Head -->
    <ellipse cx="256" cy="192" rx="90" ry="82" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="6"/>
    <path d="M 172 214 Q 256 266 340 214 Q 316 270 256 270 Q 196 270 172 214 Z" fill="#E2F1F8"/>

    ${renderFaceDetails(expr, mouth, false)}
  </g>
</svg>`;
}

const spriteCache = new Map();

export function getCharacterPng(spec) {
  const key = JSON.stringify(spec);
  if (spriteCache.has(key)) return spriteCache.get(key);

  const svg =
    spec.role === 'molecule'
      ? buildMoleculeSvg(spec)
      : buildScientistSvg(spec);

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 512 },
    font: { loadSystemFonts: false }
  });
  const pngBuffer = resvg.render().asPng();
  spriteCache.set(key, pngBuffer);
  return pngBuffer;
}

const captionCache = new Map();

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getCaptionPng(text) {
  if (captionCache.has(text)) return captionCache.get(text);

  const safeText = escapeXml(text);
  const fontSize = text.length > 14 ? 64 : 74;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="240" viewBox="0 0 1080 240">
  <defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000000" flood-opacity="0.75"/>
    </filter>
  </defs>
  <text x="540" y="140"
    text-anchor="middle"
    dominant-baseline="middle"
    font-family="Montserrat"
    font-weight="800"
    font-size="${fontSize}"
    fill="#FFFFFF"
    stroke="#000000"
    stroke-width="16"
    stroke-linejoin="round"
    paint-order="stroke"
    filter="url(#shadow)">${safeText}</text>
</svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
    font: {
      fontFiles: [fontPath],
      loadSystemFonts: false,
      defaultFontFamily: 'Montserrat'
    }
  });
  const pngBuffer = resvg.render().asPng();
  captionCache.set(text, pngBuffer);
  return pngBuffer;
}

export function buildCaptionChunks(words) {
  const chunks = [];
  let i = 0;
  while (i < words.length) {
    const w1 = words[i];
    const w2 = words[i + 1];
    // Keep punctuation-ending words alone if long, else pair 2 words (or 1 if very long)
    const endsSentence = /[.!?]$/.test(w1.word);
    if (!w2 || endsSentence || w1.word.length >= 10 || (w1.word.length + w2.word.length) > 16) {
      chunks.push({
        text: w1.word,
        start: w1.start,
        end: w1.end
      });
      i += 1;
    } else {
      chunks.push({
        text: `${w1.word} ${w2.word}`,
        start: w1.start,
        end: w2.end
      });
      i += 2;
    }
  }
  return chunks;
}
