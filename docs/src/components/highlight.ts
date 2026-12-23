/** Splits code into colored parts. Small on purpose: it knows only the languages that the docs show. */
export type Kind = "keyword" | "string" | "comment" | "number" | "fn" | "add" | "remove";
export type Token = { text: string; kind?: Kind };
type Rule = [kind: Kind | undefined, pattern: RegExp];

const STRING = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y;

const js: Rule[] = [
  ["comment", /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
  ["string", STRING],
  ["string", /`(?:\\.|[^`\\])*`/y],
  ["keyword", /\b(?:import|from|export|default|const|let|var|function|return|async|await|new|if|else|for|of|in|while|try|catch|finally|throw|class|extends|type|interface|typeof|as|true|false|null|undefined)\b/y],
  ["fn", /[A-Za-z_$][\w$]*(?=\()/y],
  ["number", /\b\d[\d_]*(?:\.\d+)?\b/y],
  [undefined, /[A-Za-z_$][\w$]*/y],
];
const sql: Rule[] = [
  ["comment", /--[^\n]*/y],
  ["string", /'(?:''|[^'])*'/y],
  ["keyword", /\b(?:create|table|index|unique|primary|foreign|key|references|not|null|default|insert|into|values|select|from|where|and|or|order|by|update|set|delete|alter|add|drop|column|on|if|exists|int|integer|bigint|serial|text|varchar|nvarchar|char|numeric|decimal|timestamp|timestamptz|datetime2?|date|boolean|json|jsonb)\b/iy],
  ["number", /\b\d+(?:\.\d+)?\b/y],
  [undefined, /\w+/y],
];
const prisma: Rule[] = [
  ["comment", /\/\/[^\n]*/y],
  ["string", STRING],
  ["keyword", /\b(?:model|datasource|generator|enum|String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json)\b/y],
  ["fn", /@{1,2}[\w.]+/y],
  ["number", /\b\d+\b/y],
  [undefined, /\w+/y],
];
const shell: Rule[] = [
  ["comment", /(?<![^\s])#[^\n]*/y],
  ["string", STRING],
  ["keyword", /(?<![^\s])(?:npm|npx|pnpm|yarn|node|curl|createdb|docker|mkdir|cd|export|psql|mysql)(?=\s|$)/y],
  ["fn", /(?<![^\s])--?[A-Za-z][\w-]*/y],
  [undefined, /[^\s"'#]+/y],
];

function rulesFor(code: string, title: string): Rule[] | null {
  if (/sql$/i.test(title) && !/^(?:npm|npx) /.test(code)) return sql;
  if (/prisma$/i.test(title) && !/^(?:npm|npx) /.test(code)) return prisma;
  if (title === "terminal" || /^(?:npm|npx|node|curl) /.test(code)) return shell;
  if (/\b[jt]sx?\b/.test(title)) return js;
  return null; // folder trees and plain text
}

function scan(code: string, rules: Rule[]): Token[] {
  const tokens: Token[] = [];
  const push = (text: string, kind?: Kind) => {
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind) last.text += text;
    else tokens.push({ text, kind });
  };
  for (let i = 0; i < code.length; ) {
    let length = 0;
    for (const [kind, pattern] of rules) {
      pattern.lastIndex = i;
      const match = pattern.exec(code);
      if (!match) continue;
      push(match[0], kind);
      length = match[0].length;
      break;
    }
    if (!length) push(code[i]);
    i += length || 1;
  }
  return tokens;
}

export function highlight(code: string, title = ""): Token[] {
  // A diff: "+ line" and "- line".
  if (/^\+ /m.test(code) && /^- /m.test(code)) {
    return code.split(/(?<=\n)/).map((text) => ({ text, kind: text[0] === "+" ? "add" : text[0] === "-" ? "remove" : undefined }));
  }
  const rules = rulesFor(code, title);
  return rules ? scan(code, rules) : [{ text: code }];
}
