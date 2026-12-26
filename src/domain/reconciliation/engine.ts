import Decimal from "decimal.js";

Decimal.set({ precision: 50, rounding: Decimal.ROUND_HALF_UP });

export type Quantity = Decimal.Value;
export const decimal = (value: Quantity = 0) => new Decimal(value);
const nonnegative = (value: Quantity, label: string) => {
  const number = decimal(value);
  if (!number.isFinite() || number.lt(0))
    throw new Error(label + " must be nonnegative");
  return number;
};

export interface MaterialFlow {
  issued: Quantity;
  physicallyReceived: Quantity;
  returnedUnused?: Quantity;
  returnedScrap?: Quantity;
  reworkIssued?: Quantity;
  pendingInspection?: Quantity;
  rejected?: Quantity;
  reworkClassified?: Quantity;
  allowedLossPercent: Quantity;
  materialValue: Quantity;
  completed: boolean;
  unit: string;
}

export function reconcileMaterial(flow: MaterialFlow) {
  if (!flow.unit.trim()) throw new Error("A comparable base unit is required");
  const issued = nonnegative(flow.issued, "Issued");
  const received = nonnegative(flow.physicallyReceived, "Physical receipt");
  const unused = nonnegative(flow.returnedUnused ?? 0, "Unused return");
  const scrap = nonnegative(flow.returnedScrap ?? 0, "Scrap return");
  const rework = nonnegative(flow.reworkIssued ?? 0, "Rework issue");
  const inspection = nonnegative(
    flow.pendingInspection ?? 0,
    "Pending inspection",
  );
  const rejected = nonnegative(flow.rejected ?? 0, "Rejected");
  const classifiedRework = nonnegative(
    flow.reworkClassified ?? 0,
    "Rework classified",
  );
  const tolerance = nonnegative(flow.allowedLossPercent, "Allowed loss");
  const value = nonnegative(flow.materialValue, "Material value");
  if (tolerance.gt(100)) throw new Error("Allowed loss cannot exceed 100%");
  if (
    unused
      .plus(scrap)
      .plus(inspection)
      .plus(rejected)
      .plus(classifiedRework)
      .gt(received)
  )
    throw new Error("Receipt classification exceeds received quantity");
  if (flow.completed && inspection.gt(0))
    throw new Error("Complete inspection before confirming reconciliation");
  const eligibleInput = Decimal.max(0, issued.minus(unused));
  const difference = issued.plus(rework).minus(received);
  const allowedLoss = eligibleInput.mul(tolerance).div(100);
  const actualLoss = flow.completed ? Decimal.max(0, difference) : null;
  const excessLoss =
    actualLoss === null ? null : Decimal.max(0, actualLoss.minus(allowedLoss));
  return {
    issued,
    received,
    eligibleInput,
    unused,
    scrap,
    rework,
    inspection,
    rejected,
    outstanding: flow.completed ? decimal(0) : Decimal.max(0, difference),
    allowedLoss,
    actualLoss,
    excessLoss,
    gain: Decimal.max(0, difference.negated()),
    exposure:
      excessLoss?.mul(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) ?? null,
    lossPercent:
      actualLoss && !eligibleInput.isZero()
        ? actualLoss.div(eligibleInput).mul(100)
        : null,
    status: !flow.completed
      ? "Open"
      : excessLoss?.gt(0)
        ? "Excess loss"
        : difference.lt(0)
          ? "Material gain"
          : "Within tolerance",
  };
}
