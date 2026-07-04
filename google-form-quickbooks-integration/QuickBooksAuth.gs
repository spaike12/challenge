/**
 * OAuth2 handshake with QuickBooks Online, using the community Apps Script
 * OAuth2 library (see appsscript.json "OAuth2" dependency).
 *
 * One-time setup after credentials are in Script Properties:
 *   1. Run `authorizeQuickBooks` from the Apps Script editor.
 *   2. Open the logged URL, sign in, and approve access to the company.
 *   3. Intuit redirects back to `authCallback`, which stores the resulting
 *      tokens *and* the realmId (company ID) it hands back on that redirect.
 */

function getQuickBooksService_() {
  const config = getQuickBooksConfig_();
  return OAuth2.createService("quickbooks")
    .setAuthorizationBaseUrl("https://appcenter.intuit.com/connect/oauth2")
    .setTokenUrl("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer")
    .setClientId(config.clientId)
    .setClientSecret(config.clientSecret)
    .setCallbackFunction("authCallback")
    .setPropertyStore(PropertiesService.getScriptProperties())
    .setScope("com.intuit.quickbooks.accounting")
    .setParam("access_type", "offline");
}

function authorizeQuickBooks() {
  const service = getQuickBooksService_();
  if (service.hasAccess()) {
    Logger.log("Already authorized with QuickBooks.");
    return;
  }
  Logger.log("Open this URL to authorize QuickBooks access: %s", service.getAuthorizationUrl());
}

function authCallback(request) {
  const service = getQuickBooksService_();
  const isAuthorized = service.handleCallback(request);
  if (isAuthorized) {
    if (request.parameter.realmId) {
      PropertiesService.getScriptProperties().setProperty(
        "QBO_REALM_ID",
        request.parameter.realmId
      );
    }
    return HtmlService.createHtmlOutput(
      "QuickBooks connected successfully. You can close this tab."
    );
  }
  return HtmlService.createHtmlOutput("QuickBooks authorization denied.");
}

function resetQuickBooksAuth() {
  getQuickBooksService_().reset();
}
