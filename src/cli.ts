import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parseEventsJsonl } from './events.ts';
import { replayAll } from './replay.ts';

interface CliOptions {
  file: string;
  secretEnv: string;
  dryRun: boolean;
  delayMs: number;
  headerName: string;
}

function parseCli(argv: string[]): CliOptions {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      'secret-env': { type: 'string', default: 'HOOK_SECRET' },
      'dry-run': { type: 'boolean', default: false },
      'delay-ms': { type: 'string', default: '0' },
      'header-name': { type: 'string', default: 'x-hook-signature' },
    },
  });
  const file = parsed.positionals[0];
  if (!file) {
    throw new Error('events file is required');
  }
  const delayMs = Number(parsed.values['delay-ms']);
  if (!Number.isInteger(delayMs) || delayMs < 0) {
    throw new Error('--delay-ms must be a non-negative integer');
  }
  return {
    file,
    secretEnv: String(parsed.values['secret-env']),
    dryRun: Boolean(parsed.values['dry-run']),
    delayMs,
    headerName: String(parsed.values['header-name']),
  };
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let options: CliOptions;
  try {
    options = parseCli(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  const secret = process.env[options.secretEnv];
  if (!secret) {
    console.error(`missing secret in ${options.secretEnv}`);
    return 2;
  }
  let text: string;
  try {
    text = await readFile(options.file, 'utf8');
  } catch (error) {
    console.error(`cannot read ${options.file}: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  const { events, errors } = parseEventsJsonl(text);
  for (const error of errors) {
    console.error(error);
  }
  if (events.length === 0) {
    console.error('no valid events to replay');
    return 1;
  }
  const results = await replayAll(events, {
    secret,
    dryRun: options.dryRun,
    delayMs: options.delayMs,
    headerName: options.headerName,
  });
  for (const result of results) {
    const status = result.status === null ? 'dry-run' : String(result.status);
    const line = `${result.id} ${result.ok ? 'ok' : 'failed'} ${status}`;
    if (result.ok) {
      console.log(line);
    } else {
      console.error(`${line}${result.error ? ` ${result.error}` : ''}`);
    }
  }
  return results.every((result) => result.ok) ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => {
    process.exitCode = code;
  });
}
