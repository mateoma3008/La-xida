import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "../crypto";
import { parseAlphaVantage, QuoteError } from "../finance/quotes";
import { classifyEmail } from "../google/gmail";
import { hasFeature, SCOPES } from "../google/oauth";

describe("crypto", () => {
  it("round-trips and detects tampering", () => {
    const secret = "ya29.token-de-prueba";
    const enc = encrypt(secret);
    expect(enc).not.toContain(secret);
    expect(decrypt(enc)).toBe(secret);
    const parts = enc.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    expect(() => decrypt(parts.join("."))).toThrow();
  });
});

describe("Alpha Vantage parser", () => {
  it("parses GLOBAL_QUOTE", () => {
    const q = parseAlphaVantage(
      "VWCE.DEX",
      { "Global Quote": { "01. symbol": "VWCE.DEX", "05. price": "132.4400", "07. latest trading day": "2026-09-23", "08. previous close": "131.9000", "09. change": "0.5400", "10. change percent": "0.4094%" } },
      "EUR",
    );
    expect(q).toMatchObject({ price: 132.44, previousClose: 131.9, change: 0.54, changePct: 0.4094, currency: "EUR", asOf: "2026-09-23" });
  });
  it("rejects rate limits and empty data instead of inventing prices", () => {
    expect(() => parseAlphaVantage("AAPL", { Information: "rate limit" }, "USD")).toThrow(QuoteError);
    expect(() => parseAlphaVantage("XXXX", { "Global Quote": {} }, "USD")).toThrow(QuoteError);
  });
});

describe("Gmail classifier", () => {
  it("classifies by subject, ignores promotions", () => {
    expect(classifyEmail("Tu factura de septiembre", ["INBOX"])).toBe("invoice");
    expect(classifyEmail("Confirmación de tu reserva en el restaurante", ["INBOX"])).toBe("booking");
    expect(classifyEmail("Recordatorio: cita con el dentista", ["INBOX"])).toBe("appointment");
    expect(classifyEmail("¡50% en tu pedido!", ["INBOX", "CATEGORY_PROMOTIONS"])).toBeNull();
    expect(classifyEmail("Hola qué tal", ["INBOX"])).toBeNull();
  });
});

describe("OAuth scopes", () => {
  it("requires every calendar scope, any health scope", () => {
    expect(hasFeature(SCOPES.calendar.join(" "), "calendar")).toBe(true);
    expect(hasFeature(SCOPES.calendar[0], "calendar")).toBe(false);
    expect(hasFeature(SCOPES.health[2], "health")).toBe(true);
    expect(hasFeature("openid email", "gmail")).toBe(false);
  });
});
