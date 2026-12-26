import { randomUUID } from "node:crypto";
import Link from "next/link";
import type { Snapshot } from "@/lib/db/types";
import type { Session } from "@/lib/db/session";
import { PageHeading, Panel, DataTable, Status } from "@/components/ui/data";
import { ActionForm, BasicForm, Field } from "@/components/ui/form";
import { updateProfile } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { roleNames, roles, can } from "@/domain/permissions/roles";
import { dateLabel } from "@/lib/format";
export function Admin({
  s,
  session,
  module,
}: {
  s: Snapshot;
  session: Session;
  module: string;
}) {
  const org = s.organization.id;
  if (module === "profile")
    return (
      <>
        <PageHeading
          title="User Profile"
          description="Manage the profile associated with your session."
        />
        <Panel title="Profile">
          <div className="panel-body max-w-lg">
            <p className="text-sm mb-4">
              {session.email} · {roleNames[s.role]}
            </p>
            <BasicForm action={updateProfile} submit="Save profile">
              <Field name="display_name" label="Display name" required />
            </BasicForm>
          </div>
        </Panel>
      </>
    );
  if (!can.master(s.role))
    return (
      <PageHeading
        title="Access restricted"
        description="Owner or administrator permission is required."
      />
    );
  if (module === "settings")
    return (
      <>
        <PageHeading
          title="Organization Settings"
          description="Manage your workspace identity and regional defaults."
          actions={
            <Button asChild variant="outline">
              <Link href="/onboarding">Create organization</Link>
            </Button>
          }
        />
        <Panel title="Organization details">
          <div className="panel-body max-w-lg">
            {s.role === "owner" ? (
              <ActionForm
                organizationId={org}
                requestId={randomUUID()}
                action="settings"
                submit="Save settings"
              >
                <Field
                  name="name"
                  label="Company name"
                  value={s.organization.name}
                  required
                />
              </ActionForm>
            ) : (
              <p>{s.organization.name}</p>
            )}
            <dl className="details-grid mt-6">
              <div>
                <dt>Currency</dt>
                <dd>INR</dd>
              </div>
              <div>
                <dt>Timezone</dt>
                <dd>Asia/Kolkata</dd>
              </div>
              <div>
                <dt>Date format</dt>
                <dd>DD MMM YYYY</dd>
              </div>
            </dl>
          </div>
        </Panel>
      </>
    );
  if (module === "audit")
    return (
      <>
        <PageHeading
          title="Audit Logs"
          description="Review recent auditable organization actions."
        />
        <Panel title="Recent audit events">
          <DataTable
            headers={[
              "Date",
              "Action",
              "Entity",
              "Entity reference",
              "Actor reference",
            ]}
            rows={s.audit_logs.map((x) => [
              dateLabel(x.created_at),
              x.action,
              x.entity_type,
              x.entity_id?.slice(0, 8),
              x.actor_id.slice(0, 8),
            ])}
          />
        </Panel>
      </>
    );
  return (
    <>
      <PageHeading
        title="Team Members"
        description="Manage organization membership and invitations."
      />
      <div className="two-column">
        <Panel title="Members">
          <DataTable
            headers={["User reference", "Role", "Joined"]}
            rows={s.organization_members.map((m) => [
              m.user_id,
              roleNames[m.role],
              dateLabel(m.created_at),
            ])}
          />
        </Panel>
        {s.role === "owner" && (
          <Panel
            title="Invite team member"
            description="Share the generated invitation token with the intended email address."
          >
            <div className="panel-body">
              <ActionForm
                organizationId={org}
                requestId={randomUUID()}
                action="invite"
                submit="Create invitation"
              >
                <Field name="email" label="Email" type="email" required />
                <Field
                  name="role"
                  label="Role"
                  options={roles
                    .filter((r) => r !== "owner")
                    .map((r) => ({ value: r, label: roleNames[r] }))}
                  required
                />
              </ActionForm>
            </div>
          </Panel>
        )}
      </div>
      <Panel title="Invitations" className="mt-4">
        <DataTable
          headers={["Email", "Role", "Token", "Expires", "Status"]}
          rows={s.organization_invitations.map((i) => [
            i.email,
            roleNames[i.role],
            i.accepted_at ? "—" : i.token,
            dateLabel(i.expires_at),
            <Status
              key={i.id}
              value={i.accepted_at ? "accepted" : "pending"}
            />,
          ])}
        />
      </Panel>
    </>
  );
}
