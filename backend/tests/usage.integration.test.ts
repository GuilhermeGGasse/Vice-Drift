// tests/usage.integration.test.ts
//
// Testes de integração do sistema de contabilização de IA.
// Exigem um PostgreSQL REAL de teste (locks e transações não podem ser mockados).

import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

import type {
  ReserveAiUsageBudgetResult,
  UsageReservation,
} from "../services/plans/usage.repository.js";

// ---------------------------------------------------------------------------
// Trava de segurança: nunca rodar contra um banco que não seja de teste.
// ---------------------------------------------------------------------------

const dbUrl = process.env.TEST_DATABASE_URL ?? "";
let dbName = "";
try {
  dbName = new URL(dbUrl).pathname;
} catch {
  // URL inválida: cai na checagem abaixo.
}
if (!/test/i.test(dbName)) {
  throw new Error(
    "Recusando executar: defina TEST_DATABASE_URL apontando para um banco de TESTE (o nome do banco precisa conter 'test').",
  );
}

// O repository lê DATABASE_URL via src/config/env.ts no momento do import.
// Por isso a variável é definida AQUI e o import é dinâmico, feito depois.
// O dotenv não sobrescreve variáveis já definidas, então o .env não interfere
// e o teste não depende do vitest.config.ts.
process.env.DATABASE_URL = dbUrl;

const {
  reserveAiUsageBudget,
  settleAiUsageReservation,
  releaseAiUsageReservation,
  reapStaleAiUsageReservations,
} = await import("../services/plans/usage.repository.js");

const db = new Pool({ connectionString: dbUrl });
const createdUserIds: string[] = [];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function createUser(): Promise<string> {
  // email é UNIQUE e NOT NULL, e password_hash é NOT NULL.
  const result = await db.query(
    `
      INSERT INTO users (
        email, password_hash, plan_type, monthly_requests_count, last_reset_date
      )
      VALUES ($1, 'test-hash', 'starter', 0, NOW())
      RETURNING id
    `,
    [`test-${randomUUID()}@vicedrift.test`],
  );
  const id = String(result.rows[0].id);
  createdUserIds.push(id);
  return id;
}

function reserve(
  userId: string,
  overrides: Partial<Parameters<typeof reserveAiUsageBudget>[0]> = {},
): Promise<ReserveAiUsageBudgetResult> {
  return reserveAiUsageBudget({
    userId,
    estimatedCostUsd: 0.25,
    monthlyBudgetUsd: 100,
    rollingWindowLimitUsd: 1000,
    operationType: "test",
    ...overrides,
  });
}

async function mustReserve(
  userId: string,
  overrides: Partial<Parameters<typeof reserveAiUsageBudget>[0]> = {},
): Promise<UsageReservation> {
  const result = await reserve(userId, overrides);
  if (result.status !== "reserved") {
    throw new Error(`Esperava "reserved", recebeu "${result.status}".`);
  }
  return result.reservation;
}

async function getMonthly(userId: string) {
  const result = await db.query(
    `
      SELECT
        actual_cost_usd::float8 AS actual,
        reserved_cost_usd::float8 AS reserved,
        request_count
      FROM user_ai_usage_monthly
      WHERE user_id = $1::bigint
    `,
    [userId],
  );
  return result.rows[0] as {
    actual: number;
    reserved: number;
    request_count: number;
  };
}

async function getEvent(reservationId: string) {
  const result = await db.query(
    `
      SELECT status, actual_cost_usd::float8 AS actual, metadata
      FROM user_ai_usage_events
      WHERE id = $1::uuid
    `,
    [reservationId],
  );
  return result.rows[0] as {
    status: string;
    actual: number | null;
    metadata: Record<string, unknown>;
  };
}

async function countEvents(userId: string, status: string): Promise<number> {
  const result = await db.query(
    `
      SELECT COUNT(*)::int AS n
      FROM user_ai_usage_events
      WHERE user_id = $1::bigint AND status = $2
    `,
    [userId, status],
  );
  return result.rows[0].n as number;
}

async function backdate(reservationId: string, minutes: number): Promise<void> {
  await db.query(
    `
      UPDATE user_ai_usage_events
      SET created_at = NOW() - make_interval(mins => $2::int)
      WHERE id = $1::uuid
    `,
    [reservationId, minutes],
  );
}

afterAll(async () => {
  // ON DELETE CASCADE remove as linhas de uso e eventos.
  if (createdUserIds.length > 0) {
    await db.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [
      createdUserIds,
    ]);
  }
  await db.end();
});

// ---------------------------------------------------------------------------
// 1. Concorrência
// ---------------------------------------------------------------------------

describe("concorrência nas reservas", () => {
  it("nunca reserva além do orçamento mensal", async () => {
    const userId = await createUser();

    // Orçamento 1.00, estimativa 0.25 => no máximo 4 reservas.
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        reserve(userId, { monthlyBudgetUsd: 1 }),
      ),
    );

    const reserved = results.filter((r) => r.status === "reserved");
    const rejected = results.filter(
      (r) => r.status === "monthly_budget_exceeded",
    );

    expect(reserved).toHaveLength(4);
    expect(rejected).toHaveLength(16);

    const monthly = await getMonthly(userId);
    expect(monthly.reserved).toBeCloseTo(1, 8);
    expect(await countEvents(userId, "pending")).toBe(4);
  });

  it("nunca ultrapassa o limite da janela de 6h", async () => {
    const userId = await createUser();

    // Janela 0.75, estimativa 0.25 => no máximo 3 reservas.
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        reserve(userId, { rollingWindowLimitUsd: 0.75 }),
      ),
    );

    expect(results.filter((r) => r.status === "reserved")).toHaveLength(3);
    expect(
      results.filter((r) => r.status === "rolling_window_limit_exceeded"),
    ).toHaveLength(7);
  });

  it("usuários diferentes não interferem entre si", async () => {
    const [a, b] = await Promise.all([createUser(), createUser()]);

    const results = await Promise.all([
      ...Array.from({ length: 6 }, () => reserve(a, { monthlyBudgetUsd: 1 })),
      ...Array.from({ length: 6 }, () => reserve(b, { monthlyBudgetUsd: 1 })),
    ]);

    const byUser = (slice: ReserveAiUsageBudgetResult[]) =>
      slice.filter((r) => r.status === "reserved").length;

    expect(byUser(results.slice(0, 6))).toBe(4);
    expect(byUser(results.slice(6))).toBe(4);
  });

  it("reservas e liquidações simultâneas do mesmo usuário não geram deadlock", async () => {
    const userId = await createUser();

    for (let round = 0; round < 8; round++) {
      const pending = await Promise.all(
        Array.from({ length: 4 }, () => mustReserve(userId)),
      );

      const outcomes = await Promise.allSettled([
        ...pending.map((reservation) =>
          settleAiUsageReservation(reservation, 0.05, {
            countAsUserRequest: true,
          }),
        ),
        ...Array.from({ length: 4 }, () => reserve(userId)),
      ]);

      const failures = outcomes
        .filter((o): o is PromiseRejectedResult => o.status === "rejected")
        .map((o) => String(o.reason?.message ?? o.reason));

      // Se aparecer "deadlock detected", o lock em users no settle está faltando.
      expect(failures).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Ciclo de vida: liquidar e liberar
// ---------------------------------------------------------------------------

describe("liquidação e liberação", () => {
  it("liquida: devolve a reserva, soma o custo real e é idempotente", async () => {
    const userId = await createUser();
    const reservation = await mustReserve(userId, { estimatedCostUsd: 0.5 });

    await settleAiUsageReservation(reservation, 0.1, {
      modelName: "gpt-4.1-mini",
      inputTokens: 10,
      outputTokens: 5,
      countAsUserRequest: true,
    });

    let monthly = await getMonthly(userId);
    expect(monthly.reserved).toBeCloseTo(0, 8);
    expect(monthly.actual).toBeCloseTo(0.1, 8);
    expect(monthly.request_count).toBe(1);

    // Repetir a mesma liquidação não pode contar de novo.
    await settleAiUsageReservation(reservation, 0.1, {
      countAsUserRequest: true,
    });
    monthly = await getMonthly(userId);
    expect(monthly.actual).toBeCloseTo(0.1, 8);
    expect(monthly.request_count).toBe(1);

    // Liquidar com custo diferente deve ser rejeitado.
    await expect(
      settleAiUsageReservation(reservation, 0.2),
    ).rejects.toThrow(/already settled/i);
  });

  it("libera: devolve a reserva; repetir é inofensivo; liquidar depois falha", async () => {
    const userId = await createUser();
    const reservation = await mustReserve(userId, { estimatedCostUsd: 0.5 });

    await releaseAiUsageReservation(reservation);
    await releaseAiUsageReservation(reservation);

    const monthly = await getMonthly(userId);
    expect(monthly.reserved).toBeCloseTo(0, 8);
    expect(monthly.actual).toBeCloseTo(0, 8);
    expect((await getEvent(reservation.reservationId)).status).toBe("released");

    await expect(
      settleAiUsageReservation(reservation, 0.1),
    ).rejects.toThrow(/released/i);
  });

  it("o orçamento volta a ficar disponível depois de liberar", async () => {
    const userId = await createUser();

    const first = await mustReserve(userId, {
      estimatedCostUsd: 0.75,
      monthlyBudgetUsd: 1,
    });

    // Não cabe uma segunda reserva enquanto a primeira está pendente.
    const blocked = await reserve(userId, {
      estimatedCostUsd: 0.75,
      monthlyBudgetUsd: 1,
    });
    expect(blocked.status).toBe("monthly_budget_exceeded");

    await releaseAiUsageReservation(first);

    const afterRelease = await reserve(userId, {
      estimatedCostUsd: 0.75,
      monthlyBudgetUsd: 1,
    });
    expect(afterRelease.status).toBe("reserved");
  });
});

// ---------------------------------------------------------------------------
// 3. Falha entre reservar e liquidar: o reaper recupera
// ---------------------------------------------------------------------------

describe("reaper de reservas órfãs", () => {
  it("liquida pela estimativa uma reserva pendente antiga", async () => {
    const userId = await createUser();
    const reservation = await mustReserve(userId, { estimatedCostUsd: 0.5 });

    // Simula o processo que morreu: a reserva nunca foi liquidada.
    await backdate(reservation.reservationId, 30);

    await reapStaleAiUsageReservations(20);

    const event = await getEvent(reservation.reservationId);
    expect(event.status).toBe("settled");
    expect(event.actual).toBeCloseTo(0.5, 8);
    expect(event.metadata.reaped).toBe(true);

    const monthly = await getMonthly(userId);
    expect(monthly.reserved).toBeCloseTo(0, 8);
    expect(monthly.actual).toBeCloseTo(0.5, 8);
  });

  it("não toca em reservas recentes", async () => {
    const userId = await createUser();
    const reservation = await mustReserve(userId);

    await reapStaleAiUsageReservations(20);

    expect((await getEvent(reservation.reservationId)).status).toBe("pending");
    expect((await getMonthly(userId)).reserved).toBeCloseTo(0.25, 8);
  });

  it("reaper e liquidação real simultâneos nunca contam o custo duas vezes", async () => {
    const userId = await createUser();
    const reservation = await mustReserve(userId, { estimatedCostUsd: 0.5 });
    await backdate(reservation.reservationId, 30);

    await Promise.allSettled([
      settleAiUsageReservation(reservation, 0.1),
      reapStaleAiUsageReservations(20),
    ]);

    const monthly = await getMonthly(userId);
    expect(monthly.reserved).toBeCloseTo(0, 8);

    // Exatamente um dos dois valores (real 0.1 ou estimativa 0.5), nunca a soma.
    const isOneOfThem = [0.1, 0.5].some(
      (value) => Math.abs(monthly.actual - value) < 1e-8,
    );
    expect(isOneOfThem).toBe(true);
  });
});
