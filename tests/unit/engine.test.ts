import { describe, expect, it } from "vitest";
import { reconcileMaterial } from "../../src/domain/reconciliation/engine";
import { reconcileInvoice } from "../../src/domain/billing/engine";
import { normalizeQuantity } from "../../src/domain/units/conversion";
const base = {
  issued: 1000,
  physicallyReceived: 920,
  completed: true,
  allowedLossPercent: 5,
  materialValue: 350,
  unit: "kg",
};
describe("material reconciliation", () => {
  it("calculates 80 kg actual loss, 30 kg excess and ₹10,500 exposure", () => {
    const r = reconcileMaterial(base);
    expect(r.actualLoss?.toString()).toBe("80");
    expect(r.allowedLoss.toString()).toBe("50");
    expect(r.excessLoss?.toString()).toBe("30");
    expect(r.exposure?.toString()).toBe("10500");
  });
  it("keeps an open balance pending", () => {
    const r = reconcileMaterial({
      ...base,
      completed: false,
      physicallyReceived: 600,
    });
    expect(r.outstanding.toString()).toBe("400");
    expect(r.excessLoss).toBeNull();
  });
  it("within tolerance and gain", () => {
    expect(
      reconcileMaterial({
        ...base,
        physicallyReceived: 970,
      }).excessLoss?.toString(),
    ).toBe("0");
    expect(
      reconcileMaterial({ ...base, physicallyReceived: 1010 }).gain.toString(),
    ).toBe("10");
  });
  it("handles unused, rework, zero and invalid quantities", () => {
    expect(
      reconcileMaterial({
        ...base,
        issued: 1000,
        physicallyReceived: 900,
        returnedUnused: 100,
        reworkIssued: 100,
      }).eligibleInput.toString(),
    ).toBe("900");
    expect(
      reconcileMaterial({ ...base, issued: 0, physicallyReceived: 0 })
        .lossPercent,
    ).toBeNull();
    expect(() => reconcileMaterial({ ...base, issued: -1 })).toThrow();
    expect(() =>
      reconcileMaterial({ ...base, pendingInspection: 1 }),
    ).toThrow();
  });
  it("uses exact decimal arithmetic", () => {
    expect(
      reconcileMaterial({
        ...base,
        issued: "0.3",
        physicallyReceived: "0.2",
        allowedLossPercent: 0,
        materialValue: "10.1",
      }).exposure?.toString(),
    ).toBe("1.01");
  });
});
describe("invoice reconciliation and units", () => {
  it("detects ₹3,600 overbilling before tax", () => {
    const r = reconcileInvoice({
      eligibleQuantity: 920,
      previousQuantity: 0,
      billedQuantity: 1000,
      agreedRate: 45,
      billedRate: 45,
      tax: 900,
    });
    expect(r.expected.toString()).toBe("41400");
    expect(r.exposure.toString()).toBe("3600");
  });
  it("accounts for previous invoices and rates", () => {
    const r = reconcileInvoice({
      eligibleQuantity: 100,
      previousQuantity: 80,
      billedQuantity: 40,
      agreedRate: 10,
      billedRate: 12,
    });
    expect(r.exposure.toString()).toBe("280");
    expect(r.flags).toContain("Rate mismatch");
  });
  it("requires evidence-based conversion", () => {
    expect(() => normalizeQuantity(5, "kg", "m")).toThrow();
    expect(normalizeQuantity("2.5", "bag", "kg", "15.5").toString()).toBe(
      "38.75",
    );
  });
});
