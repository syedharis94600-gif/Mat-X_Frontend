export function safeDisplayValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Error) return value.message || value.name || 'Error';
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item === null || item === undefined) return 'N/A';
        return typeof item === 'object' ? safeDisplayValue(item) : String(item);
      })
      .join(', ');
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return '[Object]';
    }
  }
  return String(value);
}

export function hasValue(v: unknown): boolean {
  return v !== null && v !== undefined && v !== '';
}

export function formatNumericValue(
  val: unknown,
  precision = 2
): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Number.isInteger(val) ? String(val) : val.toFixed(precision);
  }
  return safeDisplayValue(val);
}

export function formatNumberStrict(val: unknown, maxDecimals = 4): string | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number(val);
  if (typeof val === 'number' && Number.isFinite(n)) {
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(maxDecimals)));
  }
  return String(val);
}

export function fmtDate(iso: unknown): string {
  if (!iso) return 'N/A';
  try {
    const d = new Date(String(iso));
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return String(iso);
  }
}

export function formatCompositionDisplay(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num.toFixed(4) : String(val);
}

export function formatChipScalar(val: unknown): string {
  if (val === null || val === undefined) return 'N/A';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
  }
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (Array.isArray(val)) return val.map((x) => formatChipScalar(x)).join(', ');
  return String(val);
}

export function humanizeKey(k: string): string {
  return String(k || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function downloadFile(filename: string, content: string | Blob, mimeType?: string): void {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parsePythonLikeLiteral(input: unknown): unknown {
  if (typeof input !== 'string') return input;
  const s = input.trim();
  if (!s) return null;
  if (s[0] !== '[' && s[0] !== '{') return input;

  let idx = 0;
  const len = s.length;

  function skipWs(): void {
    while (idx < len && /\s/.test(s[idx])) idx++;
  }

  function readString(quoteChar: string): string {
    idx++;
    let out = '';
    while (idx < len) {
      const ch = s[idx++];
      if (ch === '\\' && idx < len) {
        const esc = s[idx++];
        if (esc === 'n') out += '\n';
        else if (esc === 't') out += '\t';
        else if (esc === 'r') out += '\r';
        else out += esc;
      } else if (ch === quoteChar) {
        return out;
      } else {
        out += ch;
      }
    }
    throw new Error('Unterminated string');
  }

  function readArray(closeChar: string): unknown[] {
    idx++;
    const arr: unknown[] = [];
    skipWs();
    if (idx < len && s[idx] === closeChar) {
      idx++;
      return arr;
    }
    while (idx < len) {
      arr.push(readValue());
      skipWs();
      if (s[idx] === ',') {
        idx++;
        skipWs();
        if (s[idx] === closeChar) {
          idx++;
          return arr;
        }
      } else if (s[idx] === closeChar) {
        idx++;
        return arr;
      } else {
        throw new Error('Expected comma or closing bracket');
      }
    }
    throw new Error('Unterminated array');
  }

  function readObject(): Record<string, unknown> {
    idx++;
    const obj: Record<string, unknown> = {};
    skipWs();
    if (idx < len && s[idx] === '}') {
      idx++;
      return obj;
    }
    while (idx < len) {
      skipWs();
      const key = readValue();
      skipWs();
      if (s[idx] !== ':') throw new Error('Expected colon in dict');
      idx++;
      const val = readValue();
      obj[String(key)] = val;
      skipWs();
      if (s[idx] === ',') {
        idx++;
        skipWs();
        if (s[idx] === '}') {
          idx++;
          return obj;
        }
      } else if (s[idx] === '}') {
        idx++;
        return obj;
      } else {
        throw new Error('Expected comma or closing brace');
      }
    }
    throw new Error('Unterminated dict');
  }

  function readValue(): unknown {
    skipWs();
    if (idx >= len) throw new Error('Unexpected end');
    const ch = s[idx];
    if (ch === '[' || ch === '(') return readArray(ch === '[' ? ']' : ')');
    if (ch === '{') return readObject();
    if (ch === "'" || ch === '"') return readString(ch);

    const start = idx;
    while (idx < len && !/[\s,\]\)\}:]/.test(s[idx])) idx++;
    const token = s.slice(start, idx);
    if (token === 'True' || token === 'true') return true;
    if (token === 'False' || token === 'false') return false;
    if (token === 'None' || token === 'null') return null;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) return Number(token);
    return token;
  }

  try {
    const parsed = readValue();
    skipWs();
    return idx === len ? parsed : input;
  } catch {
    return input;
  }
}

export function parsePythonLikeList(val: unknown): unknown[] | null {
  if (val === null || val === undefined || val === '') return null;
  if (Array.isArray(val)) return val;
  const parsed = parsePythonLikeLiteral(val);
  if (Array.isArray(parsed)) return parsed;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const inner = trimmed.slice(1, -1).trim();
      if (!inner) return [];
      return inner
        .split(',')
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
    return [trimmed];
  }
  return [String(val)];
}

export function parsePythonLikeDict(val: unknown): Record<string, unknown> | string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  const parsed = parsePythonLikeLiteral(val);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return String(val);
}

export function tryParseObjectValue(v: unknown): Record<string, unknown> | null {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  if (typeof v === 'string') {
    const t = v.trim();
    if (t.startsWith('{') && t.endsWith('}')) {
      const parsed = parsePythonLikeDict(t);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

export function formatMissingProcessFieldsText(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'N/A';
  const items = parsePythonLikeList(val);
  if (Array.isArray(items)) {
    return items.length ? items.map(String).join(', ') : 'None';
  }
  return String(val);
}

export function formatProvenanceReadable(val: unknown): {
  text: string;
  entries: Array<[string, string]> | null;
} {
  if (val === null || val === undefined || val === '') return { text: 'N/A', entries: null };
  const parsed = parsePythonLikeDict(val);
  if (parsed && typeof parsed === 'object') {
    const entries = Object.entries(parsed).map(([k, v]): [string, string] => [
      k,
      v === null || v === undefined
        ? 'N/A'
        : typeof v === 'object'
          ? safeDisplayValue(v)
          : String(v),
    ]);
    const text = entries.map(([k, v]) => `${k}: ${v}`).join(' · ');
    return { text: text || 'None', entries };
  }
  return { text: String(parsed), entries: null };
}

export function toLimitationList(val: unknown): string[] | null {
  if (val === null || val === undefined) return null;
  if (Array.isArray(val)) {
    return val.filter((x) => x !== null && x !== undefined && String(x).trim() !== '').map(String);
  }
  if (typeof val === 'string') {
    const tr = val.trim();
    if (!tr) return [];
    if (tr.startsWith('[')) {
      const parsed = parsePythonLikeList(tr);
      return Array.isArray(parsed)
        ? parsed.filter((x) => x !== null && x !== undefined && String(x).trim() !== '').map(String)
        : [tr];
    }
    return [tr];
  }
  return [String(val)];
}

export function getStatusBadgeClass(statusStr: unknown): string {
  const u = String(statusStr || '').toUpperCase();
  if (!u || u === 'N/A') return 'prov-UNAVAILABLE';
  if (
    u.includes('UNAVAILABLE') ||
    u.includes('MISSING') ||
    u.includes('NO_MATCH') ||
    u.includes('ABSENT') ||
    u.includes('NOT_PRESENT') ||
    u.includes('NONE') ||
    u.includes('FAIL') ||
    u.includes('DO_NOT')
  ) {
    return 'prov-UNAVAILABLE';
  }
  if (
    u.includes('AVAILABLE') ||
    u.includes('COMPLETE') ||
    u.includes('MATCHED') ||
    u.includes('SUPPORTED') ||
    u.includes('DOCUMENTED') ||
    u.includes('PRESENT') ||
    u.includes('VERIFIED') ||
    u.includes('SOURCE')
  ) {
    return 'prov-SOURCE_VALUE';
  }
  if (
    u.includes('HEURISTIC') ||
    u.includes('AMBIGUOUS') ||
    u.includes('PARTIAL') ||
    u.includes('GAP') ||
    u.includes('OBSERVATION') ||
    u.includes('INVENTORY') ||
    u.includes('NOT_EXECUTED') ||
    u.includes('PLANNED') ||
    u.includes('OPEN')
  ) {
    return 'prov-AI_INTERPRETATION';
  }
  return 'prov-DERIVED_VALUE';
}

export function parseElementsList(raw: unknown): string[] {
  return String(raw || '')
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
