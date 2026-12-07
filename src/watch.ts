import fs from 'node:fs';

/** Call `onChange` (debounced) whenever anything under `root` changes. Returns a stop function. */
export function watch(root: string, onChange: () => void, debounceMs = 120): () => void {
  let timer: NodeJS.Timeout | undefined;
  const w = fs.watch(root, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(onChange, debounceMs); });
  return () => { clearTimeout(timer); w.close(); };
}
