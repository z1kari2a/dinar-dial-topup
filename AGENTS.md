<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Manual settlement uses the authenticated admin-only `manual_settle_transaction` RPC with a transaction row lock; refund/profit and an immutable audit entry commit together while provider diagnostics remain unchanged.
- App-internal provider actions use authenticated TanStack server functions and server-only helpers; this keeps credentials out of client bundles.
- Verify the caller's database admin role before dynamically loading the privileged client; browser flags never authorize financial actions.
- Reserve each recharge UUID with a unique database key before POST and never retry ambiguous POSTs; this prevents duplicate charges across concurrent requests.
- Keep stored provider keys AES-GCM encrypted with an app-generated server secret and return only presence metadata; saved credentials must not be readable by browsers.
- Grant the admin role only from the database trigger on a confirmed auth email; unconfirmed sign-ups must never gain access.
- Admin read-only lists (transactions, logs) query through the browser client under admin-only SELECT policies; all writes and provider calls go through server functions.
- Mark a recharge Failed straight from the POST only on an explicit 4xx JSON refusal with no operation id (`postOutcome`); timeouts, 5xx and non-JSON stay uncertain, since those may still have charged.
- Screens are built from the `frame` utility and semantic tokens in `src/styles.css`; the recharge form lives once in `src/components/recharge-card.tsx` and is reused by the home and recharge pages, so the money path has one implementation.
- All provider traffic goes through the central `provider` helper; digital purchases re-read the exact catalogue line and bill payments re-read the live bill before the single reserved POST, while integration toggles fail closed for disabled services.
- Customer rates: a per-customer amount-range rule (`commission_rules`) overrides the flat per-product rate via `rateFor`; service categories, brand and login reports live in DB tables and are written only through `manageCustomers`/`reportLoginProblem` server functions.
- Customer error presentation uses the shared browser-safe customer-messages module in customer projections and UI boundaries; raw provider diagnostics stay untouched in admin storage to preserve troubleshooting.
- Unsettled orders with an operation id are re-verified by the managed 15-minute schedule (lowered to save Cloud resources) at /api/public/jobs/sweep-pending via `sweepPending`; refunds/profits stay in `settle`, so a dropped connection never strands a balance.
- Admin wallet reads derive the account from the stored recharge key and use the official SDK's exact DZT issuer through the central provider's unauthenticated Horizon GET; only amounts reach the UI, and unavailable reads never become zero or an assumed DZD conversion.
- Phone plan offers come live per number from get-phone-offers (event stream, ~60 s); submitOrder re-reads them and requires the exact name and price before the POST, so a stale or edited offer is never sent.
