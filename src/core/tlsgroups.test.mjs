// V9 1.2: TLS key-share codes, from the IANA Supported Groups registry and RFC 10024.
import { describe, expect, it } from "vitest";
import { CATEGORY, classifyGroup, isHybridPq } from "./tlsgroups.mjs";
import { isNewGroup } from "../../server/live.mjs";

describe("TLS key-share groups", () => {
  it.each([
    [0x001d, "X25519", CATEGORY.classical],
    [0x0017, "P-256", CATEGORY.classical],
    [0x0018, "P-384", CATEGORY.classical],
    [0x11ec, "X25519MLKEM768", CATEGORY.hybridPq],
    [0x0201, "MLKEM768", CATEGORY.standalonePq],
    [0x6399, "X25519Kyber768Draft00", CATEGORY.draft],
  ])("0x%s is %s, %s", (code, name, category) => {
    expect(classifyGroup(code)).toMatchObject({ code, name, category });
  });
  it("unknown codes stay unknown and are never counted as safe", () => {
    for (const code of [0x0000, 0x0019, 0x001e, 0x0200, 0x0202, 0x11eb, 0x11ed, 0x11ee, 0xfe30, 0xffff]) {
      expect(classifyGroup(code).category).toBe(CATEGORY.unknown);
      expect(isHybridPq(code)).toBe(false);
      expect(isNewGroup(code)).toBe(false);
    }
    expect(classifyGroup(null).category).toBe(CATEGORY.unknown);
    expect(classifyGroup(0x1234).name).toBe("group 0x1234");
  });
  it("0x0201 (standalone ML-KEM) is never counted as hybrid, and the Kyber draft is not current", () => {
    expect(isHybridPq(0x0201)).toBe(false);
    expect(isNewGroup(0x0201)).toBe(false);
    expect(isNewGroup(0x6399)).toBe(false);
  });
  it("only 0x11ec turns a sheet sage", () => {
    const sage = [];
    for (let code = 0; code <= 0xffff; code++) if (isNewGroup(code)) sage.push(code);
    expect(sage).toEqual([0x11ec]);
  });
});
