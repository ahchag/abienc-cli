import { isDynamic, type TypeNode } from "./types.ts";

export function stripHex(value: string): string {
  const text = value.trim();
  return text.startsWith("0x") || text.startsWith("0X") ? text.slice(2) : text;
}

export function word(value: bigint): string {
  const mod = 1n << 256n;
  let normalised = value % mod;
  if (normalised < 0n) normalised += mod;
  return normalised.toString(16).padStart(64, "0");
}

function rightPad(hex: string): string {
  const remainder = hex.length % 64;
  return remainder === 0 ? hex : hex + "0".repeat(64 - remainder);
}

export function toBigInt(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isInteger(value)) throw new Error(`expected an integer, received ${value}`);
    return BigInt(value);
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (text === "") throw new Error("empty numeric value");
    return BigInt(text);
  }
  throw new Error(`cannot read a number from ${typeof value}`);
}

function toList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  }
  throw new Error("expected a JSON array for array and tuple values");
}

function encodeUint(bits: number, value: unknown): string {
  const number = toBigInt(value);
  if (number < 0n) throw new Error(`uint${bits} cannot be negative`);
  if (number >= 1n << BigInt(bits)) throw new Error(`value does not fit in uint${bits}`);
  return word(number);
}

function encodeInt(bits: number, value: unknown): string {
  const number = toBigInt(value);
  const bound = 1n << BigInt(bits - 1);
  if (number < -bound || number >= bound) throw new Error(`value does not fit in int${bits}`);
  return word(number);
}

function encodeAddress(value: unknown): string {
  const hex = stripHex(String(value)).toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(hex)) throw new Error(`invalid address: ${String(value)}`);
  return hex.padStart(64, "0");
}

function encodeBool(value: unknown): string {
  const text = String(value).toLowerCase();
  if (text === "true" || text === "1") return word(1n);
  if (text === "false" || text === "0") return word(0n);
  throw new Error(`invalid bool: ${String(value)}`);
}

function encodeFixedBytes(size: number, value: unknown): string {
  const hex = stripHex(String(value)).toLowerCase();
  if (!/^[0-9a-f]*$/.test(hex) || hex.length !== size * 2) {
    throw new Error(`expected ${size} bytes of hex for bytes${size}`);
  }
  return hex.padEnd(64, "0");
}

export function encodeSequence(nodes: TypeNode[], values: unknown[]): string {
  if (nodes.length !== values.length) {
    throw new Error(`expected ${nodes.length} arguments, received ${values.length}`);
  }
  const heads: string[] = [];
  const tails: string[] = [];
  let offset = nodes.length * 32;
  nodes.forEach((node, index) => {
    if (isDynamic(node)) {
      const tail = encodeDynamic(node, values[index]);
      heads.push(word(BigInt(offset)));
      tails.push(tail);
      offset += tail.length / 2;
    } else {
      heads.push(encodeStatic(node, values[index]));
    }
  });
  return heads.join("") + tails.join("");
}

function encodeStatic(node: TypeNode, value: unknown): string {
  switch (node.kind) {
    case "uint":
      return encodeUint(node.bits, value);
    case "int":
      return encodeInt(node.bits, value);
    case "address":
      return encodeAddress(value);
    case "bool":
      return encodeBool(value);
    case "fixedBytes":
      return encodeFixedBytes(node.size, value);
    case "array": {
      const items = toList(value);
      if (node.length !== null && items.length !== node.length) {
        throw new Error(`expected ${node.length} items, received ${items.length}`);
      }
      return items.map((item) => encodeStatic(node.element, item)).join("");
    }
    case "tuple":
      return encodeSequence(node.components, toList(value));
    default:
      throw new Error(`${node.kind} values live in the tail`);
  }
}

function encodeDynamic(node: TypeNode, value: unknown): string {
  switch (node.kind) {
    case "string": {
      const hex = Buffer.from(String(value), "utf8").toString("hex");
      return word(BigInt(hex.length / 2)) + rightPad(hex);
    }
    case "bytes": {
      const text = String(value);
      const hex = text.startsWith("0x") ? stripHex(text) : Buffer.from(text, "utf8").toString("hex");
      if (hex.length % 2 !== 0) throw new Error("hex payload must have an even number of digits");
      return word(BigInt(hex.length / 2)) + rightPad(hex);
    }
    case "array": {
      const items = toList(value);
      if (node.length !== null && items.length !== node.length) {
        throw new Error(`expected ${node.length} items, received ${items.length}`);
      }
      const body = encodeSequence(items.map(() => node.element), items);
      return node.length === null ? word(BigInt(items.length)) + body : body;
    }
    case "tuple":
      return encodeSequence(node.components, toList(value));
    default:
      return encodeStatic(node, value);
  }
}
