# abienc-cli

Encode EVM function calldata from a JSON ABI and a comma separated argument list. Everything runs locally on Node built-ins: no npm packages, no RPC endpoint, no key material.

## Quick start

```sh
git clone https://github.com/ahchag/abienc-cli
cd abienc-cli
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x000000000000000000000000000000000000dEaD,100
```

```text
0xa9059cbb000000000000000000000000000000000000000000000000000000000000dead0000000000000000000000000000000000000000000000000000000000000064
```

`erc20.json` is a plain ABI array. The tool picks the `function` entry whose name matches, maps each input type to an encoder and emits the four byte selector followed by the head and tail words.

## Options

| Flag | Meaning |
| --- | --- |
| `--args a,b` | Argument list, split on top level commas. Arrays and tuples keep their brackets. |
| `--selector 0x????????` | Override the selector when the function is not in the built-in table. |
| `--json` | Print `{ function, selector, inputs, calldata }` instead of raw hex. |
| `-h`, `--help` | Print usage. |

Exit codes: `0` encoded, `1` encoding or ABI error, `2` bad flags.

## Supported types

- `uint<M>` and `int<M>` for every M that is a multiple of 8
- `address`, `bool`, `bytes<M>`
- `bytes` and `string`, length prefixed in the tail
- fixed and dynamic arrays, including arrays of dynamic values
- tuples with named components, nested to any depth

Dynamic values are placed in the tail and referenced by a byte offset measured from the start of the argument block, following the contract ABI specification.

## Selectors

The first four bytes of `keccak256` over the canonical signature are not derived here, because Node ships SHA-3 rather than Keccak. Common ERC-20 and ERC-721 names resolve from a small table; anything else needs `--selector`, which you can copy from a block explorer or a build artefact.

## Development

```sh
npm test
```

Tests use `node:test` and cover head only functions, dynamic strings, arrays and the selector fallback. The source is erasable TypeScript: types are stripped at load time, so there is no build step and no emit directory.

## Limitations

- No signature database lookup beyond the built-in names.
- Arguments arrive as strings; hex and decimal are both accepted for integers.
- Output is calldata only. The tool never signs or broadcasts a transaction.
