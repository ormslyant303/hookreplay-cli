export interface ReplayEvent {
  id: string;
  url: string;
  body: unknown;
  headers?: Record<string, string>;
}

export interface ParseResult {
  events: ReplayEvent[];
  errors: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseEventLine(line: string, lineNumber: number): ReplayEvent | string {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return `line ${lineNumber}: invalid JSON`;
  }
  if (!isRecord(raw)) {
    return `line ${lineNumber}: event must be an object`;
  }
  if (typeof raw.url !== 'string' || raw.url.length === 0) {
    return `line ${lineNumber}: url must be a non-empty string`;
  }
  if (!('body' in raw)) {
    return `line ${lineNumber}: body is required`;
  }
  const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : `line-${lineNumber}`;
  let headers: Record<string, string> | undefined;
  if (raw.headers !== undefined) {
    if (!isRecord(raw.headers)) {
      return `line ${lineNumber}: headers must be an object`;
    }
    headers = {};
    for (const [key, value] of Object.entries(raw.headers)) {
      if (typeof value !== 'string') {
        return `line ${lineNumber}: header ${key} must be a string`;
      }
      headers[key] = value;
    }
  }
  return { id, url: raw.url, body: raw.body, headers };
}

export function parseEventsJsonl(text: string): ParseResult {
  const events: ReplayEvent[] = [];
  const errors: string[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      return;
    }
    const parsed = parseEventLine(trimmed, index + 1);
    if (typeof parsed === 'string') {
      errors.push(parsed);
    } else {
      events.push(parsed);
    }
  });
  return { events, errors };
}
