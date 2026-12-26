# Business rules

## Physical movements

Posting requires approval and an active job. Issuance cannot exceed planned quantity. A receipt references exactly one job material line and is allocated FIFO across outstanding issue lines. A material-specific conversion with documented evidence is required for non-base units. A receipt with gain outside agreed allowance is rejected for manual review.

Physical quantity includes accepted, rejected, rework-classified, pending inspection, unused returns and returned scrap. These classifications must total the normalized quantity. Inspection consumes existing pending classification without adding physical quantity. Rework issuance is limited to previously classified rework.

## Reconciliation

For open jobs, outstanding = max(0, primary issue + rework issues − all physical receipts). Loss and exposure are undetermined until the job is explicitly completed. On completion, physical shortage is actual loss, returned unused material reduces eligible input, and returned scrap is counted as a physical return. Returned scrap is tracked separately from process loss.

Allowed loss = eligible primary input × loss percentage / 100. Actual loss = max(0, primary issue + rework issues − all physical receipts). Excess loss = max(0, actual loss − allowed loss). Exposure = excess loss × the snapshotted material value, rounded to currency cents. Gain is preserved separately. Jobs with pending inspection cannot be completed.

For the requested 1,000 kg, 920 kg returned, 5% loss tolerance and ₹350/kg example, actual loss is 80 kg, allowable loss is 50 kg, excess is 30 kg and potential exposure is ₹10,500.

## Billing

The applicable agreement rate and loss tolerance are stored on job lines. Entered rates and quantities are matched against the job snapshot. Available quantity is determined by issued, processed received, accepted or completed fixed-job billing basis. Prior non-rejected invoice quantities and additional charges reduce remaining eligibility. Approved-operation billing requires a future operation quantity register.

Pre-tax expected charges are based on eligible billed quantity and remaining approved extras. Billed pre-tax = quantity × billed rate + extras. Exposure = max(0, billed pre-tax − expected pre-tax). Tax is separately recorded. A duplicate vendor invoice number creates a review discrepancy without posting a second invoice. Approval requires review of outstanding invoice-line exceptions.

Exposure is a potential discrepancy value, with resolution notes and status recorded for human review. There are no automatic payment changes or debit notes.

## Imports

XLSX and CSV registers are previewed and mapped by the user. Match vendor, material, process, job and unit identifiers deterministically; ambiguous references are rejected with source row numbers. Source document references are mandatory for transaction imports. A batch is atomic, and its file/sheet digest is unique per organization and register. Imported jobs start in draft and must be approved before issue or receipt register imports. Spreadsheet formulas are rejected and exported text is secured against formula injection.

## Outstanding lifecycle rules

Owners and admins may reverse eligible open-job issues and receipts with a reason. Each reversal adds an immutable compensating ledger entry and releases affected FIFO receipt allocations while retaining original history. Dependent invoices, inspections, allocated receipts, rework and completed jobs require review. Adjustment and completed-job correction workflows remain pending. Configurable process-waste treatment, transformation/yield rules, manually selected allocations, gross/tare recording, and additional-operation quantity billing are also pending.
