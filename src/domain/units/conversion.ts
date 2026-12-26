import { decimal, type Quantity } from "../reconciliation/engine";
export function normalizeQuantity(
  quantity: Quantity,
  from: string,
  to: string,
  factor?: Quantity,
) {
  const value = decimal(quantity);
  if (!value.isFinite() || value.lte(0) || !from || !to)
    throw new Error("Positive quantity and units required");
  if (from === to) return value;
  if (
    factor === undefined ||
    !decimal(factor).isFinite() ||
    decimal(factor).lte(0)
  )
    throw new Error("Missing validated material unit conversion");
  return value.mul(decimal(factor)).toDecimalPlaces(6);
}
