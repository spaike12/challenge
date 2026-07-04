/**
 * Central place for the exact Google Form question titles this script
 * expects, and thin helpers around Script Properties (where credentials
 * live so nothing sensitive is committed to source).
 */

const FORM_FIELDS = {
  DATE: "Expense Date",
  VENDOR: "Vendor / Payee",
  AMOUNT: "Amount",
  EXPENSE_CATEGORY: "Expense Category",
  PAYMENT_ACCOUNT: "Payment Account",
  MEMO: "Description",
};

function getScriptProperty_(key, required) {
  const value = PropertiesService.getScriptProperties().getProperty(key);
  if (required && !value) {
    throw new Error(
      `Missing required Script Property "${key}". Set it under ` +
        "Project Settings > Script Properties before running this integration."
    );
  }
  return value;
}

function getQuickBooksConfig_() {
  return {
    clientId: getScriptProperty_("QBO_CLIENT_ID", true),
    clientSecret: getScriptProperty_("QBO_CLIENT_SECRET", true),
    environment: getScriptProperty_("QBO_ENVIRONMENT", false) || "sandbox",
    realmId: getScriptProperty_("QBO_REALM_ID", true),
  };
}

function getNotificationEmail_() {
  return (
    getScriptProperty_("NOTIFY_EMAIL", false) ||
    Session.getEffectiveUser().getEmail()
  );
}
