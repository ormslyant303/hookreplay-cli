# hookreplay-cli

Small TypeScript CLI for replaying signed webhook payloads from JSONL files against a local endpoint. It reads the shared secret from an environment variable, signs each body with HMAC-SHA256, and sends the signature in `x-hook-signature`.

The code is split into signing, parsing, replay, and CLI modules so each part can be read on its own.
Run `npm test` to execute the node:test suite.

```sh
node --experimental-strip-types src/cli.ts events.jsonl --secret-env HOOK_SECRET
```
