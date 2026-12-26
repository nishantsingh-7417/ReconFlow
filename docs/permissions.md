# Permission matrix

Database RPCs enforce all write permissions. Read access is organization-scoped, and invoice header and line reads are restricted to finance roles. RLS policies protect direct authenticated table reads.

| Operation                                   | Owner | Admin | Store manager | Production manager | Accountant | Quality inspector | Viewer |
| ------------------------------------------- | ----- | ----- | ------------- | ------------------ | ---------- | ----------------- | ------ |
| Read operational records                    | Yes   | Yes   | Yes           | Yes                | Yes        | Yes               | Yes    |
| Master data and register import             | Yes   | Yes   | —             | —                  | —          | —                 | —      |
| Create order / add draft lines              | Yes   | Yes   | —             | Yes                | —          | —                 | —      |
| Approve / close order                       | Yes   | Yes   | —             | —                  | —          | —                 | —      |
| Post issues, receipts, rework               | Yes   | Yes   | Yes           | —                  | —          | —                 | —      |
| Reverse eligible open-job material postings | Yes   | Yes   | —             | —                  | —          | —                 | —      |
| Record inspection                           | Yes   | Yes   | —             | —                  | —          | Yes               | —      |
| Confirm completion                          | Yes   | Yes   | —             | Yes                | —          | —                 | —      |
| Read / record vendor invoices               | Yes   | Yes   | —             | —                  | Yes        | —                 | —      |
| Decide invoice approval                     | Yes   | Yes   | —             | —                  | —          | —                 | —      |
| Review discrepancies                        | Yes   | Yes   | —             | Yes                | Yes        | Yes               | —      |
| Upload private documents                    | Yes   | Yes   | Yes           | Yes                | Yes        | Yes               | —      |
| Read private documents                      | Yes   | Yes   | Yes           | Yes                | Yes        | Yes               | Yes    |
| Read audit history / membership             | Yes   | Yes   | —             | —                  | —          | —                 | —      |
| Create invitations / update organization    | Yes   | —     | —             | —                  | —          | —                 | —      |
| Update own profile                          | Yes   | Yes   | Yes           | Yes                | Yes        | Yes               | Yes    |

Invitation tokens are limited to the invited authenticated email and expire after seven days. Owner-only role-changing RPC is implemented, and the team management role-editing interface is pending. Job terms, loss exposure and operational exceptions remain readable by all organization members. Restricting individual financial fields to finance roles requires a narrower policy design and UI for customers that need it.

There is no service-role key in browser code. Public deploys must use configured Supabase Auth with demo mode disabled.
