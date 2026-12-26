import Decimal from "decimal.js";

function formatDecimal(value: Decimal.Value, places: number, fixed: boolean) {
  const decimal = new Decimal(value);
  const [whole, fraction] = decimal.abs().toFixed(places).split(".");
  const grouped = new Intl.NumberFormat("en-IN").format(BigInt(whole));
  const decimals = fixed ? fraction : fraction?.replace(/0+$/, "");
  return (
    (decimal.isNegative() ? "-" : "") +
    grouped +
    (decimals ? "." + decimals : "")
  );
}

export const money = (value: Decimal.Value) => {
  const formatted = formatDecimal(value, 2, true);
  return formatted.startsWith("-")
    ? "-₹" + formatted.slice(1)
    : "₹" + formatted;
};
export const quantity = (value: Decimal.Value) =>
  formatDecimal(value, 6, false);
export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value.length === 10 ? value + "T12:00:00+05:30" : value));
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
export const title = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
