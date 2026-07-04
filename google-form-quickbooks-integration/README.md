# Google Form → QuickBooks Online (Expense) Integration

Every submission on a Google Form is recorded as an **Expense (Purchase)
transaction** in QuickBooks Online, using a Google Apps Script bound to the
Form. No server to host — Google runs the script for you.

## How it works

1. Someone submits the Google Form.
2. Apps Script's `onFormSubmit` trigger fires with the response.
3. The script looks up (or creates) the vendor, resolves the expense and
   payment account names to QuickBooks account IDs, and posts a `Purchase`
   to the QuickBooks Online Accounting API.
4. If anything fails (missing field, bad amount, QuickBooks API error), an
   email is sent to the form owner instead of failing silently.

## Files

| File | Purpose |
|---|---|
| `Code.gs` | `onFormSubmit` trigger, form-answer parsing, trigger setup |
| `QuickBooksAuth.gs` | OAuth2 handshake with QuickBooks (via the `OAuth2` Apps Script library) |
| `QuickBooksClient.gs` | QuickBooks API calls: account/vendor lookup, Purchase creation |
| `Config.gs` | Form question titles + Script Properties helpers |
| `appsscript.json` | Project manifest: OAuth2 library dependency + scopes |

## 1. Create the Google Form

Create a form with these exact questions (titles must match `FORM_FIELDS` in
`Config.gs`, or edit that file to match your form):

| Question | Type |
|---|---|
| Expense Date | Date |
| Vendor / Payee | Short answer |
| Amount | Short answer (e.g. `42.50`) |
| Expense Category | Dropdown — one option per QuickBooks **expense** account name |
| Payment Account | Dropdown — one option per QuickBooks **bank/credit card** account name |
| Description | Paragraph (optional) |

The dropdown option text must exactly match the account names in your
QuickBooks chart of accounts, since the script looks accounts up by name.

## 2. Create a QuickBooks app

1. In the [Intuit Developer portal](https://developer.intuit.com/), create
   an app with the **Accounting** scope.
2. Add a redirect URI. Apps Script prints the exact callback URL to use the
   first time you run `authorizeQuickBooks` (step 4) — copy it from the
   execution log into the app's "Redirect URIs" list, then re-run.
3. Note the app's **Client ID** and **Client Secret** (use the Sandbox
   credentials while testing).

## 3. Attach the script to the Form

1. Open the Form, click the ⋮ menu → **Script editor**.
2. Paste in each `.gs` file from this folder, and replace the generated
   `appsscript.json` with the one here (**Project Settings → Show
   "appsscript.json"** to edit the manifest directly).
3. Under **Project Settings → Script Properties**, add:
   - `QBO_CLIENT_ID`
   - `QBO_CLIENT_SECRET`
   - `QBO_ENVIRONMENT` — `sandbox` or `production`
   - `NOTIFY_EMAIL` (optional) — defaults to your own account email

## 4. Authorize QuickBooks

Run `authorizeQuickBooks` from the Apps Script editor, open the URL it logs,
and approve access to the QuickBooks company you want to record expenses
in. The callback automatically saves the access/refresh tokens and the
company's `QBO_REALM_ID` — no need to enter that manually.

## 5. Wire up the trigger

Run `createFormSubmitTrigger` once. This installs the "On form submit"
trigger that calls `onFormSubmit` for every new response.

## Testing

Submit a test response on the Form, then check:
- **Executions** tab in the Apps Script editor for the run log.
- QuickBooks (Sandbox) → **Expenses** for the new Purchase transaction.

## Notes / limitations

- Amounts are parsed as a single line item against one expense account per
  submission — this doesn't support splitting one expense across multiple
  accounts.
- `PaymentType` is hardcoded to `Cash`; change it in
  `QuickBooksClient.gs` (`createExpensePurchase_`) if you need `Check` or
  `CreditCard` semantics tied to the payment account type.
- Access tokens expire; the OAuth2 library refreshes them automatically
  using the stored refresh token, so no re-authorization should be needed
  under normal use.
