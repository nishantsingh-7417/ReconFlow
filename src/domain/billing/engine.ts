import Decimal from "decimal.js";
import { decimal, type Quantity } from "../reconciliation/engine";

export function reconcileInvoice(input: {
  eligibleQuantity: Quantity;
  previousQuantity: Quantity;
  billedQuantity: Quantity;
  agreedRate: Quantity;
  billedRate: Quantity;
  approvedExtras?: Quantity;
  previousExtras?: Quantity;
  billedExtras?: Quantity;
  tax?: Quantity;
}) {
  const values = [
    input.eligibleQuantity,
    input.previousQuantity,
    input.billedQuantity,
    input.agreedRate,
    input.billedRate,
    input.approvedExtras ?? 0,
    input.previousExtras ?? 0,
    input.billedExtras ?? 0,
    input.tax ?? 0,
  ].map(decimal);
  if (values.some((v) => !v.isFinite() || v.lt(0)) || values[2].isZero())
    throw new Error("Invalid invoice quantities or charges");
  const [
    eligible,
    previous,
    quantity,
    agreed,
    rate,
    approved,
    previousExtras,
    extra,
    tax,
  ] = values;
  const remaining = Decimal.max(0, eligible.minus(previous));
  const extraRemaining = Decimal.max(0, approved.minus(previousExtras));
  const expected = Decimal.min(quantity, remaining)
    .mul(agreed)
    .plus(Decimal.min(extra, extraRemaining))
    .toDecimalPlaces(2);
  const billed = quantity.mul(rate).plus(extra).toDecimalPlaces(2);
  const flags = [];
  if (quantity.gt(remaining))
    flags.push("Quantity exceeds remaining eligibility");
  if (!rate.eq(agreed)) flags.push("Rate mismatch");
  if (extra.gt(extraRemaining)) flags.push("Unauthorized additional charges");
  return {
    remaining,
    expected,
    billed,
    tax,
    total: billed.plus(tax),
    exposure: Decimal.max(0, billed.minus(expected)),
    flags,
  };
}
