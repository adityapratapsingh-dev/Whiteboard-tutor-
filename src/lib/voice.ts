/**
 * Pure helpers that turn lesson prose into speech a person would actually say.
 * They are shared by the browser voice and the Groq neural voice.
 */

export type SpeechChunk = { text: string; offset: number; pause: number };

const FUNCTION_WORDS: Record<string, string> = {
  sin: "sine",
  cos: "cosine",
  tan: "tangent",
  sinh: "hyperbolic sine",
  cosh: "hyperbolic cosine",
  tanh: "hyperbolic tangent",
  log: "log",
  ln: "natural log",
  sqrt: "square root",
};

const SYMBOLS: [RegExp, string][] = [
  [/≤/g, " less than or equal to "],
  [/≥/g, " greater than or equal to "],
  [/≠/g, " not equal to "],
  [/≈/g, " approximately "],
  [/±/g, " plus or minus "],
  [/→/g, " becomes "],
  [/←/g, " from "],
  [/⇒/g, " implies "],
  [/⇔/g, " if and only if "],
  [/∴/g, " therefore "],
  [/∵/g, " because "],
  [/×/g, " times "],
  [/÷/g, " divided by "],
  [/·/g, " times "],
  [/−/g, " minus "],
  [/\+/g, " plus "],
  [/=/g, " equals "],
  [/%/g, " percent "],
  [/°C/g, " degrees Celsius "],
  [/°F/g, " degrees Fahrenheit "],
  [/°/g, " degrees "],
  [/π/g, " pi "],
  [/τ/g, " tau "],
  [/θ/g, " theta "],
  [/φ/g, " phi "],
  [/ψ/g, " psi "],
  [/ω|Ω/g, " omega "],
  [/Δ|δ/g, " delta "],
  [/α/g, " alpha "],
  [/β/g, " beta "],
  [/γ/g, " gamma "],
  [/λ/g, " lambda "],
  [/μ/g, " mu "],
  [/Σ/g, " sigma "],
  [/∞/g, " infinity "],
  [/√/g, " square root of "],
  [/∫/g, " integral of "],
  [/∑/g, " sum of "],
  [/∂/g, " partial "],
  [/∇/g, " del "],
  [/∈/g, " in "],
  [/∉/g, " not in "],
  [/⊂/g, " subset of "],
  [/∪/g, " union "],
  [/∩/g, " intersection "],
  [/~/g, " approximately "],
  [/&/g, " and "],
  [/@/g, " at "],
  [/>/g, " greater than "],
  [/</g, " less than "],
];

/** Rewrite symbols and terse math into words a TTS voice can pronounce warmly. */
export function naturalSpeech(input: string): string {
  if (!input) return "";
  let text = input
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/#{1,6}\s*/g, "")
    .replace(/https?:\/\/\S+/g, " ");

  text = text.replace(
    /\b(sinh|cosh|tanh|sin|cos|tan|log|ln|sqrt)\s*\(([^()]{1,80})\)/gi,
    (_match, rawName: string, arg: string) => {
      const name = rawName.toLowerCase();
      return `${FUNCTION_WORDS[name] ?? rawName} of ${arg}`;
    },
  );

  text = text
    .replace(/\b([A-Za-z0-9]+)\s*\^\s*2\b/g, "$1 squared")
    .replace(/\b([A-Za-z0-9]+)\s*\^\s*3\b/g, "$1 cubed")
    .replace(/\b([A-Za-z0-9]+)\s*\^\s*([A-Za-z0-9]+)\b/g, "$1 to the power of $2");

  for (const [pattern, replacement] of SYMBOLS) text = text.replace(pattern, replacement);

  text = text
    .replace(/\be\.g\./gi, "for example")
    .replace(/\bi\.e\./gi, "that is")
    .replace(/\bapprox\./gi, "approximately")
    .replace(/\bvs\.?/gi, "versus")
    .replace(/\betc\./gi, "et cetera")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+-\s+/g, " minus ");

  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

function splitLong(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];
  const clauses = text.split(/(?<=[,;:])\s+/);
  const out: string[] = [];
  for (const clause of clauses) {
    if (clause.length <= maxLen) {
      out.push(clause);
      continue;
    }
    let current = "";
    for (const word of clause.split(/\s+/)) {
      if (!word) continue;
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxLen && current) {
        out.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

/**
 * Split narration into short phrases. The pauses between phrases are what make
 * a synthetic voice feel unhurried instead of like a machine reading a block.
 */
export function speechChunks(input: string, maxLen = 170): SpeechChunk[] {
  const text = input.replace(/\s+/g, " ").trim();
  if (!text) return [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: SpeechChunk[] = [];
  let cursor = 0;
  for (const sentence of sentences) {
    if (!sentence) continue;
    const at = text.indexOf(sentence, cursor);
    const sentenceOffset = at >= 0 ? at : cursor;
    const pieces = splitLong(sentence, maxLen);
    let pieceCursor = sentenceOffset;
    for (const piece of pieces) {
      const found = text.indexOf(piece, pieceCursor);
      const offset = found >= 0 ? found : pieceCursor;
      const pause = /[.!?]["')\]]*$/.test(piece) ? 240 : /[;:,]$/.test(piece) ? 90 : 20;
      chunks.push({ text: piece, offset, pause });
      pieceCursor = offset + piece.length;
    }
    cursor = sentenceOffset + sentence.length;
  }
  return chunks;
}
