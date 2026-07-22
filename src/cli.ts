import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { encodeSequence } from "./encode.ts";
import { findFunction, parseType, type AbiEntry } from "./types.ts";

const USAGE = "usage: abienc <abi.json> <function> [--args a,b] [--selector 0x????????] [--json]";

export const KNOWN_SELECTORS: Record<string, string> = {
  transfer: "a9059cbb",
  transferFrom: "23b872dd",
  approve: "095ea7b3",
  allowance: "dd62ed3e",
  balanceOf: "70a08231",
  totalSupply: "18160ddd",
  decimals: "313ce567",
  symbol: "95d89b41",
  name: "06fdde03",
};

export function splitArgs(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "[" || char === "(") depth += 1;
    if (char === "]" || char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "") parts.push(current.trim());
  return parts;
}

export function selectorFor(name: string, override?: string): string {
  if (override) {
    const hex = override.startsWith("0x") ? override.slice(2) : override;
    if (!/^[0-9a-fA-F]{8}$/.test(hex)) throw new Error("selector must be four bytes of hex");
    return hex.toLowerCase();
  }
  const known = KNOWN_SELECTORS[name];
  if (!known) throw new Error(`no built-in selector for ${name}; pass --selector`);
  return known;
}

export function buildCalldata(
  abi: AbiEntry[],
  name: string,
  rawArgs: string[],
  selectorOverride?: string,
): string {
  const entry = findFunction(abi, name);
  const inputs = entry.inputs ?? [];
  const types = inputs.map((input) => parseType(input.type, input.components));
  const encoded = encodeSequence(types, rawArgs);
  return `0x${selectorFor(name, selectorOverride)}${encoded}`;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function main(argv: string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        args: { type: "string" },
        selector: { type: "string" },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    console.error(describe(error));
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (positionals.length < 2) {
    console.error(USAGE);
    return 2;
  }
  const [abiPath, functionName] = positionals;
  try {
    const abi = JSON.parse(readFileSync(abiPath, "utf8")) as AbiEntry[];
    const rawArgs = values.args ? splitArgs(values.args) : [];
    const calldata = buildCalldata(abi, functionName, rawArgs, values.selector);
    if (values.json) {
      const entry = findFunction(abi, functionName);
      const inputs = (entry.inputs ?? []).map((input) => input.type);
      const report = { function: functionName, selector: calldata.slice(0, 10), inputs, calldata };
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(calldata);
    }
    return 0;
  } catch (error) {
    console.error(describe(error));
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
