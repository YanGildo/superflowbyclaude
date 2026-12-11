import { describe, expect, it } from "vitest";
import { fillName } from "./tgTemplates";

describe("fillName", () => {
  it("troca pelo nome", () => expect(fillName("Oi, {nome}! Tudo bem?", " Ana ")).toBe("Oi, Ana! Tudo bem?"));
  it("sem nome tira o {nome} e a vírgula", () => {
    expect(fillName("Oi, {nome}! Tudo bem?", null)).toBe("Oi! Tudo bem?");
    expect(fillName("{nome}, é só tocar", "")).toBe("é só tocar");
    expect(fillName("Obrigado, {nome}! 💜", null)).toBe("Obrigado! 💜");
  });
});
