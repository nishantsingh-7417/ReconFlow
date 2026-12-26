import Link from "next/link";
import {
  ArrowUpRight,
  Inbox,
  CircleCheck,
  Clock,
  AlertTriangle,
} from "lucide-react";
import type { ReactNode } from "react";
import { title } from "@/lib/format";
export function Status({ value }: { value: string }) {
  const good = [
    "reconciled",
    "closed",
    "approved",
    "active",
    "resolved",
    "within tolerance",
    "accepted",
    "paid",
  ].includes(value.toLowerCase());
  const bad = [
    "overdue",
    "disputed",
    "rejected",
    "excess loss",
    "high",
    "critical",
    "cancelled",
  ].includes(value.toLowerCase());
  const Icon = good ? CircleCheck : bad ? AlertTriangle : Clock;
  return (
    <span
      className={
        "status " +
        (good ? "status-good" : bad ? "status-bad" : "status-neutral")
      }
    >
      <Icon size={12} />
      {title(value)}
    </span>
  );
}
export function Panel({
  title: heading,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {heading && (
        <header className="panel-head">
          <div>
            <h2>{heading}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
export function Empty({
  heading = "Nothing to show yet",
  description = "Records will appear here as you add them.",
}: {
  heading?: string;
  description?: string;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Inbox size={23} />
      </div>
      <h3>{heading}</h3>
      <p>{description}</p>
    </div>
  );
}
export function DataTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty?: string;
}) {
  if (!rows.length) return <Empty heading={empty} />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function TextLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="text-link">
      {children}
      <ArrowUpRight size={13} />
    </Link>
  );
}
export function PageHeading({
  title: heading,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{heading}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </div>
  );
}
