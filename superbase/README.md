# ChitFlow

ChitFlow is a responsive chit bidding and Kasuru management app built with React, Vite, and JavaScript. It stores settings, in-progress bidding, monthly records, and member profit inputs in browser `localStorage`; no sample financial history is preloaded.

## Run locally

Requires Node.js 18 or later.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Run the production build and financial tests with:

```bash
npm run build
npm test
```

## Default configuration

| Setting                    |   Default |
| -------------------------- | --------: |
| Members                    |        40 |
| Groups                     |         2 |
| Months                     |        20 |
| Current month              |         1 |
| Chit amount per group      | ₹4,00,000 |
| Interest rate              |      1.5% |
| Monthly payment per person |   ₹20,000 |
| Commission                 |    ₹2,000 |

Change settings from **Admin**. Members must divide equally into groups, months must fit within the members-per-group starting-price calculation, and each record keeps the configuration snapshot used for its calculations.

## Financial rules used

- Members per group = total members ÷ groups.
- Starting price = `(members per group − (month − 1)) × (group amount × interest rate ÷ 100)`.
- Bidding begins at that month's starting price. Each group bids independently; `+₹500`, `+₹1,000`, and reset act on that base.
- Total Kasuru = sum of all group final bids − one commission.
- Kasuru per person = total Kasuru ÷ total members. The actual amount given is entered by the operator and is not rounded.
- Total distributed = actual amount given per person × members. Remaining Kasuru = total Kasuru − total distributed.
- Monthly payment per person = configured monthly payment − actual amount given per person.
- Winner payout per group = group chit amount − that group's final bid.
- Group-level difference = total group payouts − total actual monthly payments collected across members. It is not labeled as an individual member's profit.
- Individual total paid sums the adjusted monthly payment per person over saved months. Individual profit = the selected member's entered actual payout − their total paid.

## Monthly history and Excel

History records can be viewed, edited, recalculated, or deleted (with confirmation). The `.xlsx` importer reads the first worksheet and requires Month, Starting Price, Group 1 Bid, Group 2 Bid, Commission, and either Actual Kasuru distributed or Actual Given / Person. **Actual Kasuru distributed** is treated as the total amount distributed to all members and divided by the configured member count. Imported source values are retained; invalid rows are reported and skipped. Existing month numbers are skipped unless replacement is explicitly selected. The two-group import layout requires Admin to be set to two groups; save legacy `.xls` or CSV files as `.xlsx` before importing.

The exporter creates five worksheets: Monthly History, Bidding Details, Kasuru Calculation, Individual Profit Calculation, and Admin Settings.

## Data and backups

Data is local to the current browser and device. Clearing browser storage removes it. Use **Export Excel** regularly for backup; exported files can be imported again. The data access code is isolated in `src/lib/storage.js` to make a later Firebase adapter straightforward.
"# 25th-chit-"
