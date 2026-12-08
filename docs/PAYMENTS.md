# Taking payment in the app: a design, not a build

**Nothing in this document is built, and no payment gateway is wired into the code.** It sets out what taking money
inside Dargah Hub would involve, so the decision can be made with the costs in view. Building any of it needs a
business decision and a legal review first.

## How money moves today

It doesn't move through the Hub at all.

- A buyer sends an **order request**. The vendor confirms availability, price and delivery, and collects payment
  directly (UPI, cash on delivery, or whatever they agree).
- A **listing fee** is agreed between the Hub team and the vendor and collected outside the app. The plans screen
  (`#/adminplans`) records what a plan costs; it does not charge anyone.
- A **sponsored slot** is the same: the team agrees the fee, then switches the ad on.

This is worth stating plainly because it decides almost everything below: the Hub is currently an introduction
service, not a marketplace that handles money. That is a much lighter position legally and operationally.

## What changes the moment money flows through the Hub

| Area | What it brings |
|---|---|
| Regulation | Handling other people's money in India generally means working through a licensed payment aggregator. The Hub would not hold funds itself. |
| Legal | Refund, cancellation and chargeback terms; the Hub becomes a party to the transaction rather than an introducer. A lawyer must write these. |
| Tax | GST on the Hub's own commission or listing fee; invoices; vendor tax details. |
| Support | Somebody has to answer "where is my money" within hours, not days. This is the part most often underestimated. |
| Security | Card and bank details never touch this codebase. Everything goes through the provider's own hosted page or SDK. |
| Engineering | Webhooks, idempotency, reconciliation, a refund path, and a ledger that can be audited. |

## Two separate decisions

They are often confused, and the first is far easier than the second.

### 1. Charging vendors for listings and sponsored slots

The Hub is charging its own customers for its own service. No third party's money is held.

- A payment link or hosted checkout per plan is enough. No gateway integration in the app at all: the provider sends
  the vendor a link, the vendor pays, the team marks the plan paid.
- The only code needed is a `paidUntil` date on the vendor record and a reminder when it runs out.
- This is the recommended first step if money has to move at all. It is reversible and small.

### 2. Taking buyers' payments for vendors' goods

The Hub would be collecting money on behalf of someone else, which is the regulated part.

- Needs a payment aggregator with a split-settlement or route feature, so each vendor is paid directly rather than
  the Hub holding the funds.
- Needs each vendor onboarded with the provider (KYC), which is a real barrier for small shops.
- Needs refunds, disputes and a settlement report.
- Recommendation: **not now.** The current model gives small vendors a way in without paperwork, which is most of
  the Hub's value to them. Revisit only if buyers ask for it and enough vendors can complete KYC.

## If step 1 goes ahead, the shape it should take

```
vendor record       paidUntil: "2027-04-01"   plan: "shop-listing"   (set by the team)
settings/plans      what each plan costs                             (already built)
auditLog            who marked a plan paid, and when                 (already built)
```

- Store **no** card details, no bank details, no provider customer tokens in Firestore.
- A payment record keeps: the plan, the amount, the date, and the provider's reference. Nothing else.
- The provider's webhook, if used, must verify its signature and be idempotent: the same event arriving twice must
  not extend a listing twice.
- Keep the fee a flat yearly amount. Per-transaction commission drags in decision 2 by the back door.

## What is deliberately not in the code

- No payment gateway SDK, no API keys, no checkout page.
- No "pay now" button anywhere in the app.
- No stored amounts owed, balances or invoices.

Adding any of these needs explicit business approval and the legal review named above.
