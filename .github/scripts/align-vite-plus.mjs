import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";

// Dependabot bumps the vite-plus catalog entry but not the pins that must match what
// that vite-plus release depends on: the `vite` npm: alias, the Vitest override, the
// Vitest browser provider and the allowed `vite` peer version. This applies the Vite+
// "Manually Updating" procedure (https://viteplus.dev/guide/upgrade-project#manually-updating).
// It lives under .github so the project template does not copy it.
const file = new URL("../../pnpm-workspace.yaml", import.meta.url);
const source = await readFile(file, "utf8");

// One `key: value` line at the given indent, with the value optionally quoted.
const entry = (indent, key) => new RegExp(`^(${" ".repeat(indent)}${key}: )"?([^"\\n]+)"?$`, "m");

const vitePlus = source.match(entry(2, "vite-plus"))?.[2];
if (!vitePlus) throw new Error("pnpm-workspace.yaml has no vite-plus catalog entry");

const dependencies = JSON.parse(
  execFileSync("npm", ["view", `vite-plus@${vitePlus}`, "dependencies", "--json"], {
    encoding: "utf8",
  }),
);
const { vite, vitest } = dependencies;
const core = vite?.match(/^npm:@voidzero-dev\/vite-plus-core@(.+)$/)?.[1];
if (!core || !vitest) throw new Error(`Unexpected vite-plus@${vitePlus} dependencies`);

const pins = [
  [entry(2, "vite"), vite],
  [entry(2, '"@vitest/browser-playwright"'), vitest],
  [entry(2, '"vitest@\\*"'), vitest],
  [entry(4, "vite"), core],
];

let updated = source;
for (const [pattern, version] of pins) {
  if (!pattern.test(updated))
    throw new Error(`pnpm-workspace.yaml has no line matching ${pattern}`);
  updated = updated.replace(pattern, `$1"${version}"`);
}

if (updated === source) {
  console.log(`pnpm-workspace.yaml already matches vite-plus@${vitePlus}.`);
} else {
  await writeFile(file, updated);
  console.log(`Aligned pnpm-workspace.yaml with vite-plus@${vitePlus}:`, { vite, vitest });
}
