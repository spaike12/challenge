/**
 * Thin wrapper around the QuickBooks Online Accounting API v3, scoped to
 * exactly what the expense-form flow needs: resolving account/vendor names
 * to QBO IDs, and posting a Purchase (expense) transaction.
 */

const QBO_MINOR_VERSION = "65";
const LOOKUP_CACHE_SECONDS = 6 * 60 * 60;

function qboApiBaseUrl_() {
  const environment = getQuickBooksConfig_().environment;
  return environment === "production"
    ? "https://quickbooks.api.intuit.com"
    : "https://sandbox-quickbooks.api.intuit.com";
}

function qboRequest_(method, path, payload) {
  const service = getQuickBooksService_();
  if (!service.hasAccess()) {
    throw new Error(
      "Not authorized with QuickBooks yet. Run authorizeQuickBooks() first."
    );
  }
  const realmId = getQuickBooksConfig_().realmId;
  const url = `${qboApiBaseUrl_()}/v3/company/${realmId}${path}`;
  const options = {
    method,
    contentType: "application/json",
    headers: {
      Authorization: `Bearer ${service.getAccessToken()}`,
      Accept: "application/json",
    },
    muteHttpExceptions: true,
  };
  if (payload) {
    options.payload = JSON.stringify(payload);
  }

  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();
  const body = response.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error(`QuickBooks API error (${code}) for ${path}: ${body}`);
  }
  return JSON.parse(body);
}

function qboEscapeQueryValue_(value) {
  return String(value).replace(/'/g, "\\'");
}

function findAccountIdByName_(name) {
  const cache = CacheService.getScriptCache();
  const cacheKey = `qbo_account_${name}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const query = `SELECT Id FROM Account WHERE Name = '${qboEscapeQueryValue_(name)}'`;
  const result = qboRequest_(
    "get",
    `/query?query=${encodeURIComponent(query)}&minorversion=${QBO_MINOR_VERSION}`
  );
  const accounts = (result.QueryResponse && result.QueryResponse.Account) || [];
  if (accounts.length === 0) {
    throw new Error(`No QuickBooks account named "${name}" was found.`);
  }

  const accountId = accounts[0].Id;
  cache.put(cacheKey, accountId, LOOKUP_CACHE_SECONDS);
  return accountId;
}

function findOrCreateVendorId_(vendorName) {
  const cache = CacheService.getScriptCache();
  const cacheKey = `qbo_vendor_${vendorName}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const query = `SELECT Id FROM Vendor WHERE DisplayName = '${qboEscapeQueryValue_(vendorName)}'`;
  const result = qboRequest_(
    "get",
    `/query?query=${encodeURIComponent(query)}&minorversion=${QBO_MINOR_VERSION}`
  );
  const vendors = (result.QueryResponse && result.QueryResponse.Vendor) || [];

  let vendorId;
  if (vendors.length > 0) {
    vendorId = vendors[0].Id;
  } else {
    const created = qboRequest_(
      "post",
      `/vendor?minorversion=${QBO_MINOR_VERSION}`,
      { DisplayName: vendorName }
    );
    vendorId = created.Vendor.Id;
  }

  cache.put(cacheKey, vendorId, LOOKUP_CACHE_SECONDS);
  return vendorId;
}

function createExpensePurchase_({ date, vendorName, paymentAccountName, expenseAccountName, amount, memo }) {
  const paymentAccountId = findAccountIdByName_(paymentAccountName);
  const expenseAccountId = findAccountIdByName_(expenseAccountName);
  const vendorId = findOrCreateVendorId_(vendorName);

  const purchase = {
    PaymentType: "Cash",
    AccountRef: { value: paymentAccountId },
    EntityRef: { value: vendorId, type: "Vendor" },
    TxnDate: date,
    PrivateNote: memo || "",
    Line: [
      {
        Amount: amount,
        DetailType: "AccountBasedExpenseLineDetail",
        Description: memo || "",
        AccountBasedExpenseLineDetail: {
          AccountRef: { value: expenseAccountId },
        },
      },
    ],
  };

  return qboRequest_(
    "post",
    `/purchase?minorversion=${QBO_MINOR_VERSION}`,
    purchase
  );
}
