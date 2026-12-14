export declare const MESSAGE: number;
export declare const DEFAULT_PAIR: readonly [number, number];
export declare const STARTS: Readonly<Record<number, readonly [number, number, number]>>;
export declare const PAIRS: readonly (readonly [number, number])[];
export type PairFacts = {
  p: number; q: number; N: number; e: number; d: number; phi: number;
  keys: { p: bigint; q: bigint; n: bigint; phi: bigint; e: bigint; d: bigint };
  message: number; locked: number;
  starts: { works: number; longer: number; deadEnd: number; all: number[] };
};
export declare function pairFacts(p: number, q: number): PairFacts;
