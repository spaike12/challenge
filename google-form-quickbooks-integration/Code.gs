/**
 * Entry point: fires on every Google Form submission and records the
 * response as an Expense (Purchase) transaction in QuickBooks Online.
 *
 * Setup:
 *   1. Open the Form's "Script editor" (⋮ menu) and paste in these files.
 *   2. Fill in Script Properties: QBO_CLIENT_ID, QBO_CLIENT_SECRET,
 *      QBO_ENVIRONMENT ("sandbox" or "production").
 *   3. Run `authorizeQuickBooks` once (see QuickBooksAuth.gs) to connect
 *      the QuickBooks company and capture QBO_REALM_ID automatically.
 *   4. Run `createFormSubmitTrigger` once to wire up the "On form submit"
 *      trigger.
 *
 * See README.md for the full walkthrough and the exact form questions
 * this script expects (FORM_FIELDS in Config.gs).
 */

function createFormSubmitTrigger() {
  const form = FormApp.getActiveForm();
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === "onFormSubmit")
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));

  ScriptApp.newTrigger("onFormSubmit").forForm(form).onFormSubmit().create();
}

function onFormSubmit(e) {
  try {
    const answers = readFormAnswers_(e.namedValues);
    const result = createExpensePurchase_(answers);
    Logger.log("Created QuickBooks Purchase %s for %s", result.Purchase.Id, answers.vendorName);
  } catch (error) {
    notifyFailure_(error, e);
  }
}

function readFormAnswers_(namedValues) {
  const getAnswer = (title) => {
    const values = namedValues[title];
    return values && values[0] ? values[0].trim() : "";
  };

  const rawDate = getAnswer(FORM_FIELDS.DATE);
  const rawAmount = getAnswer(FORM_FIELDS.AMOUNT);
  const vendorName = getAnswer(FORM_FIELDS.VENDOR);
  const expenseAccountName = getAnswer(FORM_FIELDS.EXPENSE_CATEGORY);
  const paymentAccountName = getAnswer(FORM_FIELDS.PAYMENT_ACCOUNT);
  const memo = getAnswer(FORM_FIELDS.MEMO);

  if (!vendorName || !expenseAccountName || !paymentAccountName || !rawAmount) {
    throw new Error(
      `Form response is missing required fields. Got: ${JSON.stringify(namedValues)}`
    );
  }

  const amount = parseFloat(rawAmount.replace(/[^0-9.-]/g, ""));
  if (isNaN(amount) || amount <= 0) {
    throw new Error(`Could not parse a positive amount from "${rawAmount}".`);
  }

  const date = rawDate
    ? Utilities.formatDate(new Date(rawDate), Session.getScriptTimeZone(), "yyyy-MM-dd")
    : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

  return { date, vendorName, expenseAccountName, paymentAccountName, amount, memo };
}

function notifyFailure_(error, event) {
  Logger.log("Failed to sync form response to QuickBooks: %s", error);
  try {
    MailApp.sendEmail(
      getNotificationEmail_(),
      "Google Form → QuickBooks sync failed",
      `The following form response could not be recorded in QuickBooks:\n\n` +
        `${JSON.stringify(event && event.namedValues, null, 2)}\n\n` +
        `Error: ${error}`
    );
  } catch (mailError) {
    Logger.log("Additionally failed to send failure notification email: %s", mailError);
  }
}
