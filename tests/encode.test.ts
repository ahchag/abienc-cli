import assert from "node:assert/strict";
import test from "node:test";

import { buildCalldata, selectorFor, splitArgs } from "../src/cli.ts";
import { encodeSequence, word } from "../src/encode.ts";
import { parseType } from "../src/types.ts";

const ABI = [
  {
    type: "function",
    name: "transfer",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
  },
  { type: "function", name: "ping", inputs: [] },
];

const DEAD = "0x000000000000000000000000000000000000dEaD";

test("word pads values to 32 bytes", () => {
  assert.equal(word(1n).length, 64);
  assert.equal(word(-1n), "f".repeat(64));
});

test("transfer uses the erc20 selector", () => {
  const calldata = buildCalldata(ABI, "transfer", [DEAD, "100"]);
  assert.equal(calldata.slice(0, 10), "0xa9059cbb");
  assert.equal(calldata.slice(10, 74), "0".repeat(24) + DEAD.slice(2).toLowerCase());
  assert.equal(calldata.slice(74), word(100n));
});

test("zero argument functions return the selector only", () => {
  assert.equal(buildCalldata(ABI, "ping", [], "0x12345678"), "0x12345678");
});

test("dynamic string writes offset, length and data", () => {
  const encoded = encodeSequence([parseType("string")], ["hi"]);
  assert.equal(encoded.slice(0, 64), word(32n));
  assert.equal(encoded.slice(64, 128), word(2n));
  assert.equal(encoded.slice(128, 192), "6869" + "0".repeat(60));
});

test("uint256 array writes a length prefix", () => {
  const encoded = encodeSequence([parseType("uint256[]")], ["[1,2]"]);
  assert.equal(encoded.slice(0, 64), word(32n));
  assert.equal(encoded.slice(64, 128), word(2n));
  assert.equal(encoded.slice(128, 192), word(1n));
  assert.equal(encoded.slice(192, 256), word(2n));
});

test("splitArgs keeps nested commas together", () => {
  assert.deepEqual(splitArgs("0xabc,100"), ["0xabc", "100"]);
  assert.deepEqual(splitArgs("1,[2,3]"), ["1", "[2,3]"]);
});

test("unknown names need a selector override", () => {
  assert.throws(() => selectorFor("ping"), /--selector/);
  assert.equal(selectorFor("ping", "0xABCDEF01"), "abcdef01");
});
