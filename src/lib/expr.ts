/**
 * A tiny, safe math-expression compiler for board plots and 3D surfaces.
 * No eval(), no Function(), bounded input, deterministic errors.
 */

export class ExprError extends Error {
  position: number;
  constructor(message: string, position = 0) {
    super(message);
    this.name = "ExprError";
    this.position = position;
  }
}

type Token =
  | { t: "num"; v: number; pos: number }
  | { t: "id"; v: string; pos: number }
  | { t: "op"; v: string; pos: number }
  | { t: "("; pos: number }
  | { t: ")"; pos: number }
  | { t: ","; pos: number }
  | { t: "end"; pos: number };

const MAX_EXPR_LENGTH = 220;
const MAX_TOKENS = 400;

const NORMALISE: Record<string, string> = {
  "×": "*",
  "·": "*",
  "÷": "/",
  "−": "-",
  "–": "-",
  "—": "-",
  "π": "pi",
  "√": "sqrt ",
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

type FnDef = { arity: number | [number, number]; fn: (...a: number[]) => number };

const FUNCTIONS: Record<string, FnDef> = {
  sin: { arity: 1, fn: Math.sin },
  cos: { arity: 1, fn: Math.cos },
  tan: { arity: 1, fn: Math.tan },
  asin: { arity: 1, fn: Math.asin },
  acos: { arity: 1, fn: Math.acos },
  atan: { arity: 1, fn: Math.atan },
  atan2: { arity: 2, fn: Math.atan2 },
  sinh: { arity: 1, fn: Math.sinh },
  cosh: { arity: 1, fn: Math.cosh },
  tanh: { arity: 1, fn: Math.tanh },
  sqrt: { arity: 1, fn: Math.sqrt },
  cbrt: { arity: 1, fn: Math.cbrt },
  abs: { arity: 1, fn: Math.abs },
  ln: { arity: 1, fn: Math.log },
  log: { arity: 1, fn: Math.log10 },
  log10: { arity: 1, fn: Math.log10 },
  log2: { arity: 1, fn: Math.log2 },
  exp: { arity: 1, fn: Math.exp },
  floor: { arity: 1, fn: Math.floor },
  ceil: { arity: 1, fn: Math.ceil },
  round: { arity: 1, fn: Math.round },
  trunc: { arity: 1, fn: Math.trunc },
  sign: { arity: 1, fn: Math.sign },
  min: { arity: [1, 8], fn: (...a) => Math.min(...a) },
  max: { arity: [1, 8], fn: (...a) => Math.max(...a) },
  pow: { arity: 2, fn: Math.pow },
  mod: { arity: 2, fn: (a, b) => a % b },
  clamp: { arity: 3, fn: (v, lo, hi) => Math.min(hi, Math.max(lo, v)) },
  sec: { arity: 1, fn: (a) => 1 / Math.cos(a) },
  csc: { arity: 1, fn: (a) => 1 / Math.sin(a) },
  cot: { arity: 1, fn: (a) => 1 / Math.tan(a) },
};

function tokenize(rawInput: string): Token[] {
  if (rawInput.length > MAX_EXPR_LENGTH) {
    throw new ExprError(`Expression is too long (max ${MAX_EXPR_LENGTH} characters)`);
  }
  let input = rawInput;
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const norm = NORMALISE[ch];
    if (norm) {
      input = input.slice(0, i) + norm + input.slice(i + 1);
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < input.length && /[0-9.]/.test(input[j])) j++;
      if (j < input.length && /[eE]/.test(input[j])) {
        let k = j + 1;
        if (k < input.length && /[+-]/.test(input[k])) k++;
        if (k < input.length && /[0-9]/.test(input[k])) {
          while (k < input.length && /[0-9]/.test(input[k])) k++;
          j = k;
        }
      }
      const raw = input.slice(i, j);
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new ExprError(`Bad number "${raw}"`, i);
      tokens.push({ t: "num", v: value, pos: i });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /[a-zA-Z0-9_]/.test(input[j])) j++;
      tokens.push({ t: "id", v: input.slice(i, j).toLowerCase(), pos: i });
      i = j;
      continue;
    }
    if (ch === "*" && input[i + 1] === "*") {
      tokens.push({ t: "op", v: "^", pos: i });
      i += 2;
      continue;
    }
    if ("+-*/^%".includes(ch)) {
      tokens.push({ t: "op", v: ch, pos: i });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ t: "(", pos: i });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ t: ")", pos: i });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ t: ",", pos: i });
      i++;
      continue;
    }
    throw new ExprError(`Unexpected character "${ch}"`, i);
  }
  tokens.push({ t: "end", pos: input.length });
  if (tokens.length > MAX_TOKENS) throw new ExprError("Expression is too complex");
  return tokens;
}

type Node =
  | { k: "num"; v: number }
  | { k: "var"; name: string; pos: number }
  | { k: "unary"; op: string; a: Node }
  | { k: "binary"; op: string; a: Node; b: Node }
  | { k: "call"; name: string; args: Node[]; pos: number };

class Parser {
  private tokens: Token[];
  private i = 0;
  private depth = 0;

  constructor(input: string) {
    this.tokens = tokenize(input);
  }

  private peek(): Token {
    return this.tokens[this.i];
  }

  private next(): Token {
    return this.tokens[this.i++];
  }

  private expect(t: Token["t"]): Token {
    const tok = this.next();
    if (tok.t !== t) throw new ExprError(`Expected "${t}"`, tok.pos);
    return tok;
  }

  parse(): Node {
    const node = this.parseAdditive();
    const tok = this.peek();
    if (tok.t !== "end") {
      throw new ExprError(`Unexpected "${tok.t === "op" || tok.t === "id" ? tok.v : tok.t}"`, tok.pos);
    }
    return node;
  }

  private guard<T>(fn: () => T): T {
    if (++this.depth > 120) throw new ExprError("Expression is nested too deeply");
    try {
      return fn();
    } finally {
      this.depth--;
    }
  }

  private parseAdditive(): Node {
    return this.guard(() => {
      let a = this.parseTerm();
      for (;;) {
        const tok = this.peek();
        if (tok.t === "op" && (tok.v === "+" || tok.v === "-")) {
          this.next();
          a = { k: "binary", op: tok.v, a, b: this.parseTerm() };
        } else break;
      }
      return a;
    });
  }

  private startsPrimary(tok: Token): boolean {
    return tok.t === "num" || tok.t === "id" || tok.t === "(";
  }

  private parseTerm(): Node {
    return this.guard(() => {
      let a = this.parseUnary();
      for (;;) {
        const tok = this.peek();
        if (tok.t === "op" && (tok.v === "*" || tok.v === "/" || tok.v === "%")) {
          this.next();
          a = { k: "binary", op: tok.v, a, b: this.parseUnary() };
        } else if (this.startsPrimary(tok)) {
          // implicit multiplication: 2x, 3(x+1), x sin(y)
          a = { k: "binary", op: "*", a, b: this.parseUnary() };
        } else break;
      }
      return a;
    });
  }

  private parsePower(): Node {
    return this.guard(() => {
      const base = this.parsePrimary();
      const tok = this.peek();
      if (tok.t === "op" && tok.v === "^") {
        this.next();
        return { k: "binary", op: "^", a: base, b: this.parseUnary() };
      }
      return base;
    });
  }

  private parseUnary(): Node {
    const tok = this.peek();
    if (tok.t === "op" && (tok.v === "+" || tok.v === "-")) {
      this.next();
      return { k: "unary", op: tok.v, a: this.parseUnary() };
    }
    return this.parsePower();
  }

  private parsePrimary(): Node {
    const tok = this.next();
    if (tok.t === "num") return { k: "num", v: tok.v };
    if (tok.t === "(") {
      const inner = this.parseAdditive();
      this.expect(")");
      return inner;
    }
    if (tok.t === "id") {
      const name = tok.v;
      if (this.peek().t === "(") {
        const def = FUNCTIONS[name];
        if (!def) throw new ExprError(`Unknown function "${name}"`, tok.pos);
        this.next();
        const args: Node[] = [];
        if (this.peek().t !== ")") {
          args.push(this.parseAdditive());
          while (this.peek().t === ",") {
            this.next();
            args.push(this.parseAdditive());
          }
        }
        this.expect(")");
        const [lo, hi] = Array.isArray(def.arity) ? def.arity : [def.arity, def.arity];
        if (args.length < lo || args.length > hi) {
          throw new ExprError(`"${name}" expects ${lo === hi ? lo : `${lo}-${hi}`} argument(s)`, tok.pos);
        }
        return { k: "call", name, args, pos: tok.pos };
      }
      if (name in CONSTANTS) return { k: "num", v: CONSTANTS[name] };
      if (name === "sqrt") {
        // Support the unicode radical without parentheses: √16, 2√9
        return { k: "call", name, args: [this.parseUnary()], pos: tok.pos };
      }
      if (name in FUNCTIONS) throw new ExprError(`"${name}" needs parentheses`, tok.pos);
      return { k: "var", name, pos: tok.pos };
    }
    throw new ExprError("Expected a number, variable, or (", tok.pos);
  }
}

export type Scope = Record<string, number>;
export type CompiledExpr = (scope?: Scope) => number;

const cache = new Map<string, CompiledExpr>();
const CACHE_LIMIT = 250;

function compileNode(node: Node): CompiledExpr {
  switch (node.k) {
    case "num": {
      const v = node.v;
      return () => v;
    }
    case "var": {
      const name = node.name;
      return (scope) => {
        const v = scope?.[name];
        if (v === undefined) throw new ExprError(`Unknown variable "${name}"`);
        return v;
      };
    }
    case "unary": {
      const a = compileNode(node.a);
      return node.op === "-" ? (scope) => -a(scope) : a;
    }
    case "binary": {
      const a = compileNode(node.a);
      const b = compileNode(node.b);
      switch (node.op) {
        case "+":
          return (s) => a(s) + b(s);
        case "-":
          return (s) => a(s) - b(s);
        case "*":
          return (s) => a(s) * b(s);
        case "/":
          return (s) => a(s) / b(s);
        case "%":
          return (s) => a(s) % b(s);
        case "^":
          return (s) => Math.pow(a(s), b(s));
        default:
          throw new ExprError(`Unknown operator "${node.op}"`);
      }
    }
    case "call": {
      const def = FUNCTIONS[node.name];
      const args = node.args.map(compileNode);
      return (s) => def.fn(...args.map((arg) => arg(s)));
    }
  }
}

/** Compile an expression once; results are cached. */
export function compile(expr: string): CompiledExpr {
  const key = expr.trim();
  const hit = cache.get(key);
  if (hit) return hit;
  const ast = new Parser(key).parse();
  const fn = compileNode(ast);
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, fn);
  return fn;
}

/** Evaluate a single expression. Throws ExprError on bad input or unknown variables. */
export function evaluate(expr: string, scope: Scope = {}): number {
  return compile(expr)(scope);
}

/** Try an expression, returning null instead of throwing. */
export function tryEvaluate(expr: string, scope: Scope = {}): number | null {
  try {
    const v = compile(expr)(scope);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
