// tests/billing-period.test.ts
//
// Requer que `getBillingPeriodStart` seja EXPORTADA em usage.repository.ts
// (basta colocar `export` na frente da função).

import { describe, expect, it } from "vitest";

import { getBillingPeriodStart } from "../services/plans/usage.repository.js";

const utc = (iso: string) => new Date(iso);

describe("getBillingPeriodStart", () => {
  it("mantém o dia da âncora em meses normais", () => {
    const anchor = utc("2026-10-17T15:00:00Z");

    expect(getBillingPeriodStart(anchor, utc("2026-10-17T16:00:00Z"))).toBe("2026-10-17");
    // Ainda não chegou a hora da renovação em novembro.
    expect(getBillingPeriodStart(anchor, utc("2026-11-17T14:00:00Z"))).toBe("2026-10-17");
    expect(getBillingPeriodStart(anchor, utc("2026-11-17T15:00:00Z"))).toBe("2026-11-17");
  });

  it("ajusta para o último dia em meses curtos, sem derivar", () => {
    const anchor = utc("2026-01-31T10:00:00Z");

    expect(getBillingPeriodStart(anchor, utc("2026-02-28T12:00:00Z"))).toBe("2026-02-28");
    expect(getBillingPeriodStart(anchor, utc("2026-03-15T12:00:00Z"))).toBe("2026-02-28");
    // Volta ao dia 31 em março: a âncora não "escorregou" para o dia 28.
    expect(getBillingPeriodStart(anchor, utc("2026-03-31T11:00:00Z"))).toBe("2026-03-31");
  });

  it("trata ano bissexto", () => {
    const anchor = utc("2024-01-31T10:00:00Z");

    expect(getBillingPeriodStart(anchor, utc("2024-02-29T12:00:00Z"))).toBe("2024-02-29");
  });

  it("vira o ano corretamente", () => {
    const anchor = utc("2026-12-15T09:00:00Z");

    expect(getBillingPeriodStart(anchor, utc("2027-01-14T09:00:00Z"))).toBe("2026-12-15");
    expect(getBillingPeriodStart(anchor, utc("2027-01-15T09:00:00Z"))).toBe("2027-01-15");
  });
});
