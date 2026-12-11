# SofizPay Flexy
- [x] Current request: admin manual success/failure settlement for unresolved orders without operation IDs, required audit note, atomic refund/profit; 50 tests passed, both UI outcomes verified, duplicate/opposite and non-admin decisions rejected, temporary fixtures removed
- [x] Arabic RTL dashboard and all requested views
- [x] Private authentication and access for the designated administrator email
- [x] Encrypted API settings and real endpoint integration
- [x] Deduplication, live verification, transaction history and redacted logs
- [x] User-approved configurable database-backed request limits
- [x] Tests, setup guide, environment example and source delivery
- [x] Read-only provider tests with the trial key the user sent in chat (history + connection); never print the key
- [x] Real recharge test — user declined; they will run it themselves from the site
- [x] Email + password sign-up/sign-in as the first screen (with password reset); admin role only after the email is confirmed
- [x] Modern framed redesign, direct recharge on home, live SofizPay offers page
- [ ] Idoom internet recharge (4G / ADSL) beside Flexy
- [ ] Customer accounts: open sign-up, admin invites by email and sets profit rate per product; invited-only access, prepaid balance, profit accrues as earnings paid out later
- [ ] Customer area: own balance, recharge at his rates, his orders and rates
- [x] Merge the second project's features (phone, debts, amount-range rates, categories, rates table, brand, sign-in reports, customer summary) keeping this design
- [x] Remix setup: SOFIZ_ENCRYPTION_KEY already set; user declined replacing it twice, so it stays as-is (api_settings is empty, so nothing is encrypted with it yet)
- [ ] Use every logo from the uploaded Flexy library in suitable places while preserving the current design
- [x] Audit every official SofizPay API documentation page; record endpoints, fields, responses, statuses, errors, webhooks and uncertainties without assumptions
- [x] Classify all documented capabilities P1–P4 and map them to the existing schema, central integration and admin screens
- [ ] Implement documented missing integrations incrementally without breaking current features or running real charges
- [ ] Deliver discovered/integrated/blocked capability lists, endpoints used, setup steps and test results
- [ ] Honor the latest exclusion: no SofizPay logo and no CIB/Edahabia payment integration or payment prompts; remove payment-reference UI added with the logo gallery
- [x] Apply the uploaded games/apps documentation: family list first, then one catalogue search per family
- [x] Customer catalogue with a dedicated named, branded page for every game/product family and visible customer profit rates
- [x] Verify the customer catalogue and purchase-confirmation flow without executing a real purchase
- [x] Current request: complete customer product details, requirements and purchase options (16 live families; mobile/desktop purchase review verified as a test customer, no purchase sent)
- [x] Current request: sanitize all customer refusal surfaces while preserving original admin diagnostics (46 tests; stored original and rendered sanitized refusal verified; temporary test data removed)
- [x] Customer side menu (drawer) on phone too

- [x] Current request: live admin wallet balance using the official SDK account/asset definition; 5500 DZT read and refreshed through the mobile UI as a temporary admin, role removed, 32 tests passed, no charge executed

- [ ] Current request: downloadable official documentation archive and review of phone-specific offers and unimplemented capabilities, without financial calls

- [ ] Current request: Dz currency labels, Algerian darja amount reading (2000 = ميتين الف; 20000 = زوج ملاين), independent app name and removal of provider-affiliation wording
