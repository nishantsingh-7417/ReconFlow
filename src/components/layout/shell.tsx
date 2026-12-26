"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Bell,
  ClipboardList,
  ArrowUpFromLine,
  ArrowDownToLine,
  BookOpen,
  ShieldCheck,
  RotateCcw,
  Calculator,
  ReceiptText,
  TriangleAlert,
  Building2,
  Boxes,
  Workflow,
  IndianRupee,
  Ruler,
  Upload,
  Files,
  ChartNoAxesCombined,
  Settings,
  Users,
  History,
  UserRound,
  Menu,
  PanelLeftClose,
  ChevronRight,
  Search,
  LogOut,
  PanelLeftOpen,
  FlaskConical,
} from "lucide-react";
import { Brand } from "./brand";
import { logout, switchOrganization } from "@/app/actions";
import type { Session } from "@/lib/db/session";
import { can } from "@/domain/permissions/roles";

const groups = [
  {
    label: "Overview",
    items: [{ href: "dashboard", name: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Operations",
    items: [
      { href: "jobs", name: "Job Work Orders", icon: ClipboardList },
      { href: "issues", name: "Material Issues", icon: ArrowUpFromLine },
      { href: "receipts", name: "Material Receipts", icon: ArrowDownToLine },
      { href: "ledger", name: "Material Ledger", icon: BookOpen },
      { href: "quality", name: "Quality Inspection", icon: ShieldCheck },
      { href: "rework", name: "Returns & Rework", icon: RotateCcw },
    ],
  },
  {
    label: "Reconciliation",
    items: [
      {
        href: "reconciliation",
        name: "Material Reconciliation",
        icon: Calculator,
      },
      {
        href: "invoices",
        name: "Invoice Reconciliation",
        icon: ReceiptText,
        finance: true,
      },
      {
        href: "discrepancies",
        name: "Discrepancy Center",
        icon: TriangleAlert,
      },
    ],
  },
  {
    label: "Master data",
    items: [
      { href: "vendors", name: "Vendors", icon: Building2 },
      { href: "materials", name: "Materials", icon: Boxes },
      { href: "processes", name: "Processes", icon: Workflow },
      { href: "agreements", name: "Rate Agreements", icon: IndianRupee },
      { href: "units", name: "Units of Measurement", icon: Ruler },
    ],
  },
  {
    label: "Data & analytics",
    items: [
      { href: "imports", name: "Import Center", icon: Upload, admin: true },
      { href: "documents", name: "Documents", icon: Files },
      { href: "reports", name: "Reports", icon: ChartNoAxesCombined },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        href: "settings",
        name: "Organization Settings",
        icon: Settings,
        admin: true,
      },
      { href: "team", name: "Team Members", icon: Users, admin: true },
      { href: "audit", name: "Audit Logs", icon: History, admin: true },
      { href: "profile", name: "User Profile", icon: UserRound },
    ],
  },
];
export function Shell({
  session,
  children,
  notificationCount,
}: {
  session: Session;
  children: ReactNode;
  notificationCount: number;
}) {
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [profile, setProfile] = useState(false);
  const pathname = usePathname(),
    current = pathname.split("/")[2] ?? "dashboard";
  const active =
    groups.flatMap((g) => g.items).find((i) => i.href === current)?.name ??
    "Workspace";
  const role = session.organization!.role;
  return (
    <div className="shell">
      <aside
        className={
          "sidebar " +
          (collapsed ? "collapsed " : "") +
          (mobile ? "mobile-open" : "")
        }
        aria-label="Main navigation"
      >
        <div className="sidebar-brand">
          <Link href="/app/dashboard">
            <Brand />
          </Link>
          <button
            aria-label="Collapse navigation"
            className="top-icon"
            onClick={() => {
              if (mobile) setMobile(false);
              else setCollapsed(true);
            }}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {groups.map((g) => (
            <div className="nav-group" key={g.label}>
              <p className="nav-label">{g.label.toUpperCase()}</p>
              {g.items
                .filter(
                  (i) =>
                    !("finance" in i && i.finance && !can.finance(role)) &&
                    !("admin" in i && i.admin && !can.master(role)),
                )
                .map((i) => (
                  <Link
                    title={i.name}
                    aria-current={current === i.href ? "page" : undefined}
                    href={"/app/" + i.href}
                    key={i.href}
                    className={
                      "nav-link " + (current === i.href ? "active" : "")
                    }
                    onClick={() => setMobile(false)}
                  >
                    <i.icon size={17} strokeWidth={1.8} />
                    <span>{i.name}</span>
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          ReconFlow <span className="float-right">v0.1</span>
          <div className="mt-1">Every movement accounted for.</div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="top-group">
            <button
              className="top-icon mobile-only"
              aria-label="Open navigation"
              onClick={() => {
                setCollapsed(false);
                setMobile(!mobile);
              }}
            >
              <Menu size={21} />
            </button>
            {collapsed && (
              <button
                className="top-icon"
                title="Expand navigation"
                onClick={() => setCollapsed(false)}
              >
                <PanelLeftOpen size={20} />
              </button>
            )}
            <form action={switchOrganization} className="org-control">
              <Building2 size={18} className="text-slate-500 flex-shrink-0" />
              <select
                aria-label="Switch organization"
                name="organization_id"
                defaultValue={session.organization!.id}
                onChange={(e) => e.currentTarget.form?.requestSubmit()}
              >
                {session.memberships.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </form>
          </div>
          <div className="top-group">
            <form
              action="/app/search"
              className="search-top flex items-center gap-2 rounded-md border border-slate-200 p-2 text-slate-500"
            >
              <Search size={16} />
              <input
                name="q"
                aria-label="Global search"
                placeholder="Search records…"
                className="w-36 bg-transparent outline-none text-xs"
              />
            </form>
            <Link
              className="top-icon relative"
              href="/app/discrepancies"
              aria-label="Notifications and discrepancies"
            >
              <Bell size={19} />
              {notificationCount > 0 && (
                <span className="absolute right-2 top-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
            </Link>
            <div className="relative">
              <button
                className="flex items-center gap-2"
                onClick={() => setProfile(!profile)}
                aria-expanded={profile}
                aria-label="User menu"
              >
                <span className="avatar">
                  {session.email.slice(0, 2).toUpperCase()}
                </span>
                <span className="profile-label text-xs text-slate-600">
                  {session.demo ? "Demo Owner" : session.email.split("@")[0]}
                </span>
              </button>
              {profile && (
                <div className="absolute right-0 top-11 w-52 bg-white border border-slate-200 rounded-lg shadow-lg p-2">
                  <Link
                    className="nav-link"
                    href="/app/profile"
                    onClick={() => setProfile(false)}
                  >
                    <UserRound size={16} /> User profile
                  </Link>
                  <Link
                    className="nav-link"
                    href="/onboarding"
                    onClick={() => setProfile(false)}
                  >
                    <Building2 size={16} /> Add organization
                  </Link>
                  <form action={logout}>
                    <button className="nav-link w-full">
                      <LogOut size={16} /> Sign out
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content">
          <div className="breadcrumb">
            <Link href="/app/dashboard">Workspace</Link>
            <ChevronRight size={13} />
            <span className="text-slate-700 font-medium">{active}</span>
          </div>
          {session.demo && (
            <div className="demo-banner">
              <span className="flex items-center gap-2">
                <FlaskConical size={16} /> <strong>Local demo</strong> ·
                Fictional records stored on this computer
              </span>
              <Link
                href="/onboarding"
                className="text-xs font-semibold whitespace-nowrap hover:underline"
              >
                Create organization
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
