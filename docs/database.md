# Database

Migrations live in `supabase/migrations`. Run them in filename order against a Supabase project. The local demo applies the common migrations and skips those requiring the Supabase Storage schema.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ORGANIZATIONS ||--o{ VENDORS : owns
    ORGANIZATIONS ||--o{ MATERIALS : owns
    ORGANIZATIONS ||--o{ PROCESSES : owns
    ORGANIZATIONS ||--o{ UNITS : defines
    ORGANIZATIONS ||--o{ ORGANIZATION_INVITATIONS : issues
    ORGANIZATIONS ||--|| ORGANIZATION_SETTINGS : configures
    MATERIALS ||--o{ MATERIAL_ALIASES : identifies
    MATERIALS ||--o{ UNIT_CONVERSIONS : permits
    VENDORS ||--o{ RATE_AGREEMENTS : signs
    PROCESSES ||--o{ RATE_AGREEMENTS : defines
    MATERIALS ||--o{ RATE_AGREEMENTS : covers
    VENDORS ||--o{ JOB_ORDERS : receives
    PROCESSES ||--o{ JOB_ORDERS : performs
    JOB_ORDERS ||--|{ JOB_ORDER_LINES : contains
    MATERIALS ||--o{ JOB_ORDER_LINES : specifies
    UNITS ||--o{ JOB_ORDER_LINES : measures
    JOB_ORDERS ||--o{ MATERIAL_ISSUES : dispatches
    MATERIAL_ISSUES ||--|{ MATERIAL_ISSUE_LINES : contains
    JOB_ORDER_LINES ||--o{ MATERIAL_ISSUE_LINES : tracks
    JOB_ORDERS ||--o{ MATERIAL_RECEIPTS : receives
    MATERIAL_RECEIPTS ||--|{ MATERIAL_RECEIPT_LINES : contains
    JOB_ORDER_LINES ||--o{ MATERIAL_RECEIPT_LINES : tracks
    MATERIAL_ISSUE_LINES ||--o{ RECEIPT_ALLOCATIONS : matches
    MATERIAL_RECEIPT_LINES ||--o{ RECEIPT_ALLOCATIONS : allocates
    MATERIAL_RECEIPT_LINES ||--o{ QUALITY_INSPECTIONS : classifies
    JOB_ORDER_LINES ||--o{ MATERIAL_LEDGER : posts
    JOB_ORDER_LINES ||--o| RECONCILIATION_RESULTS : calculates
    JOB_ORDERS ||--o{ VENDOR_INVOICES : bills
    VENDOR_INVOICES ||--|{ VENDOR_INVOICE_LINES : contains
    JOB_ORDER_LINES ||--o{ VENDOR_INVOICE_LINES : matches
    JOB_ORDERS ||--o{ DISCREPANCIES : flags
    DISCREPANCIES ||--o{ DISCREPANCY_COMMENTS : discusses
    JOB_ORDERS ||--o{ DOCUMENTS : supports
    ORGANIZATIONS ||--o{ IMPORT_BATCHES : imports
    IMPORT_BATCHES ||--o{ IMPORT_ROWS : preserves
    ORGANIZATIONS ||--o{ AUDIT_LOGS : records
```

All tenant-owned records have an organization identifier. Composite references ensure related vendor, material, process, order, line, or document IDs belong to that company. Quantities and rates use numeric(18,6); reconciliation tolerance calculations retain higher precision. Financial exposure is rounded to two decimal places. The snapshot serializes numeric columns as strings for exact decimal handling in TypeScript.

Posted issues, receipts, their lines, allocations, inspections, ledger entries, reconciliation results, invoice lines, import rows and audit logs have immutable triggers. Invoice headers have controlled approval updates. Each operational request has an idempotency key scoped to organization and actor. Document numbering uses a unique sequence per organization, prefix, and year.

## Migrations

1. Foundation schema and constraints.
2. RLS, least-privilege table grants, membership/role helpers.
3. Onboarding, snapshots, atomic operational commands.
4. Private storage policies (Supabase).
5. Precision transport, finite numeric checks and immutable records.
6. Multiple draft job lines, aggregate order status, closure, duplicate-invoice flags and document registration.
7. Atomic, idempotent register imports and source references.
8. Cleanup policy for unregistered private uploads (Supabase).
9. Immutable compensating movement reversals and reversal-aware receipt allocations.

The schema includes invoice allocation through invoice line references and single-result reconciliation snapshots for this release. Separate reconciliation run history and fine-grained contributing invoice receipt allocations are follow-up work.
