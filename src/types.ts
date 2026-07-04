export type AbiComponent = {
  name: string;
  type: string;
  components?: AbiComponent[];
};

export type AbiEntry = {
  type: string;
  name?: string;
  inputs?: AbiComponent[];
  outputs?: AbiComponent[];
  stateMutability?: string;
};

export type TypeNode =
  | { kind: "uint"; bits: number }
  | { kind: "int"; bits: number }
  | { kind: "address" }
  | { kind: "bool" }
  | { kind: "fixedBytes"; size: number }
  | { kind: "bytes" }
  | { kind: "string" }
  | { kind: "array"; length: number | null; element: TypeNode }
  | { kind: "tuple"; components: TypeNode[] };

const UINT = /^uint(\d*)$/;
const INT = /^int(\d*)$/;
const FIXED_BYTES = /^bytes(\d+)$/;

export function parseType(text: string, components?: AbiComponent[]): TypeNode {
  const trimmed = text.trim();
  if (trimmed.endsWith("]")) {
    const open = trimmed.lastIndexOf("[");
    const inner = trimmed.slice(0, open);
    const size = trimmed.slice(open + 1, -1);
    const element = parseType(inner, components);
    return { kind: "array", length: size === "" ? null : Number(size), element };
  }
  if (trimmed === "tuple") {
    const list = components ?? [];
    return { kind: "tuple", components: list.map((item) => parseType(item.type, item.components)) };
  }
  if (trimmed === "address") return { kind: "address" };
  if (trimmed === "bool") return { kind: "bool" };
  if (trimmed === "string") return { kind: "string" };
  if (trimmed === "bytes") return { kind: "bytes" };
  const fixed = FIXED_BYTES.exec(trimmed);
  if (fixed) return { kind: "fixedBytes", size: Number(fixed[1]) };
  const unsigned = UINT.exec(trimmed);
  if (unsigned) return { kind: "uint", bits: unsigned[1] === "" ? 256 : Number(unsigned[1]) };
  const signed = INT.exec(trimmed);
  if (signed) return { kind: "int", bits: signed[1] === "" ? 256 : Number(signed[1]) };
  throw new Error(`unsupported ABI type: ${text}`);
}

export function isDynamic(node: TypeNode): boolean {
  if (node.kind === "bytes" || node.kind === "string") return true;
  if (node.kind === "array") return node.length === null || isDynamic(node.element);
  if (node.kind === "tuple") return node.components.some(isDynamic);
  return false;
}

export function findFunction(abi: AbiEntry[], name: string): AbiEntry {
  const entry = abi.find((item) => item.type === "function" && item.name === name);
  if (!entry) throw new Error(`function not found in ABI: ${name}`);
  return entry;
}
