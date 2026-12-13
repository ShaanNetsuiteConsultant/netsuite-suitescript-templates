# NetSuite SuiteScript 2.1 Templates

Reusable SuiteScript 2.1 starters for the patterns I use most on Oracle NetSuite projects: inbound integrations, high-volume processing, login-free approvals and error logging that support teams can actually use.

All code is generic. There is no client code, data or account-specific configuration in this repository. Record, field and script IDs are examples, so rename them to match your account.

## What's inside

| File | Script type | What it shows |
|---|---|---|
| [`src/restlet/rl_customer_upsert.js`](src/restlet/rl_customer_upsert.js) | RESTlet | Create-or-update by external ID so integration retries never create duplicates, one JSON response shape, every failure logged |
| [`src/mapreduce/mr_saved_search_processor.js`](src/mapreduce/mr_saved_search_processor.js) | Map/Reduce | Saved-search input, grouping in `map`, one write per record in `reduce`, and all errors collected in `summarize` |
| [`src/suitelet/sl_po_email_approval.js`](src/suitelet/sl_po_email_approval.js) | Suitelet | Approve or reject a purchase order from an email link without a NetSuite login |
| [`src/lib/approval_link.js`](src/lib/approval_link.js) | Library | Signed, expiring links with HMAC-SHA256 (`N/crypto`) and an API Secret |
| [`src/lib/error_logger.js`](src/lib/error_logger.js) | Library | Writes failures to a custom record with script, stage, record and message |

## How the pieces fit

```
Salesforce / middleware ──▶ RESTlet ──▶ NetSuite records
                               │
Saved search ──▶ Map/Reduce ───┼──▶ error_logger ──▶ customrecord_script_error_log ──▶ support saved search
                               │
Approval email ──▶ Suitelet ◀──┴── approval_link (signed, expiring, single use)
```

## Setup

1. Create the custom record `customrecord_script_error_log` with the fields listed at the top of `src/lib/error_logger.js`.
2. For the approval flow, create an API Secret with script ID `custsecret_approval_link_hmac` (Setup > Company > API Secrets) and allow it for the Suitelet and the script that sends the email.
3. Upload the `src` folder to the File Cabinet (or add it to an SDF project under `FileCabinet/SuiteScripts`), then create script records and deployments:
   - RESTlet: role with Customer create and edit; call it with OAuth 2.0 or TBA.
   - Map/Reduce: set the `custscript_mrsp_search_id` parameter to your saved search.
   - Suitelet: script ID `customscript_sl_po_email_approval`, deployment `customdeploy_sl_po_email_approval`, Available Without Login.
4. Test in a sandbox account before deploying to production.

## Conventions

- SuiteScript 2.1 with `const`/arrow functions and `@NModuleScope SameAccount`.
- Every entry point catches errors, logs them through `error_logger`, and fails in a predictable way.
- Integrations match on external ID so a retried request updates instead of duplicating.
- Governance-heavy work goes in Map/Reduce, not in user events.

## About me

Shantanu Kumar, Oracle NetSuite Technical Consultant · [Portfolio](https://shaannetsuiteconsultant.github.io/) · [LinkedIn](https://www.linkedin.com/in/shantanu-kumar-netsuite/)

Released under the [MIT License](LICENSE).
