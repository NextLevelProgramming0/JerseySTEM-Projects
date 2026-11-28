
/**
 * BPA-742 - Mark Script Inactive
 *
 * Based on BPA-736's checkThreeDaysNotRunning.js.
 */

function runMarkScriptInactive(e) {
  Runner.run(
    "Provide an option to mark MySQL scripts inactive",
    () => checkThreeDaysNotRunning(e),
    e
  );
}

/**
 * Set the database table and Slack channel we'll be working with.
 */
function checkThreeDaysNotRunning(e) {
  const table = "Team_TECH_BPA.script_tracker";
  const schema = "Team_TECH_BPA";
  const slackChannel = "automation-errors";

  /**
   * Open a read-only connection since we're only checking script activity.
   */
  const connection = Database.getReadOnlySQLConnection(schema);

  /**
   * Find scripts that haven't run successfully in the last three days
   * and haven't already been marked as inactive.
   */
  try {
    const inactiveScriptResults = Database.bulkRead(
      connection,
      `
        select *
        FROM ${table}
        WHERE last_success < DATE_SUB(NOW(), INTERVAL 3 DAY)
          AND is_active = TRUE
      `,
      [
        "name",
        "function_name",
        "last_run",
        "last_success",
        "message"
      ]
    );

    /**
     * Store the scripts we found so we can send a notification for each one.
     */
    const threeDaysNotRunning = [];
    let count = 0;

    /**
     * Go through the results and save the details for each script.
     */
    for (const inactiveScript of inactiveScriptResults) {
      count++;

      threeDaysNotRunning.push({
        name: inactiveScript.name,
        functionName: inactiveScript.function_name,
        lastRun: inactiveScript.last_run,
        lastSuccess: inactiveScript.last_success,
        message: inactiveScript.message
      });
    }

    /**
     * Keep track of how many Slack notifications are actually sent.
     */
    let notificationCount = 0;

    /**
     * Only send notifications if we found scripts that need attention.
     */
    if (threeDaysNotRunning.length > 0) {

      /**
       * Send a separate Slack message for each script.
       */
      for (const scriptInfo of threeDaysNotRunning) {
        try {

          /**
           * Create a link where someone can choose to leave the script
           * alone or mark it as inactive.
           */
          const scriptLink = getScriptLink(
            scriptInfo.name,
            scriptInfo.functionName
          );

          /**
           * Include the script name, function name, and confirmation link.
           */
          const slackMessage =
            `Name: ${scriptInfo.name}\n` +
            `Function: ${scriptInfo.functionName}\n` +
            `<${scriptLink}|Leave Alone or Mark Inactive>`;

          /**
           * During testing, log the message instead of posting it to Slack.
           */
          if (Test.isTest()) {
            Logger.log(
              `Post to ${slackChannel}:\n${slackMessage}`
            );
          } else {

            /**
             * Send the message to Slack and update the notification count.
             */
            Slack.postMessageToChannel(
              slackChannel,
              slackMessage
            );

            notificationCount += 1;
          }

        } catch (error) {

          /**
           * Log any issues with a notification and move on to the next script.
           */
          Logger.log(
            `❌ Error sending report to slack channel ` +
            `${slackChannel}: ${error.message}`
          );
        }
      }
    }

    /**
     * Record how many notifications were sent once everything is finished.
     */
    if (notificationCount > 0) {
      Logger.log(
        `Sent ${notificationCount} notifications to ${slackChannel}`
      );
    }

    /**
     * Return a summary of how many scripts were found.
     */
    return (
      `Found ${count} active scripts that have not ` +
      `run successfully for 3 or more days`
    );

  } finally {

    /**
     * Always close the database connection, even if something goes wrong.
     */
    connection.close();
  }
}


/**
 * Build a link to BPA-742's confirmation page.
 * The link includes the script name and function name
 * so the correct script can be identified.
 */
function getScriptLink(scriptName, functionName) {

  /**
   * Get the Web App URL saved in the project's Script Properties.
   */
  const webAppUrl = PropertiesService
    .getScriptProperties()
    .getProperty("BPA742_WEB_APP_URL");

  /**
   * Stop the process if the Web App URL hasn't been configured.
   */
  if (!webAppUrl) {
    throw new Error(
      "Missing BPA742_WEB_APP_URL script property."
    );
  }

  /**
   * Check whether the URL already contains parameters
   * so we know which separator to use.
   */
  const separator = webAppUrl.includes("?") ? "&" : "?";

  /**
   * Add the script name and function name to the URL.
   * Encoding the values makes sure special characters
   * don't cause problems with the link.
   */
  return (
    webAppUrl +
    separator +
    "scriptName=" + encodeURIComponent(scriptName) +
    "&functionName=" + encodeURIComponent(functionName)
  );
}

/**
 * Check whether the current user has permission
 * to update a script's status.
 */
function isAuthorizedUser() {

  /**
   * Get the signed-in user's email address and
   * format it so it can be compared consistently.
   */
  const userEmail = Session
    .getActiveUser()
    .getEmail()
    .trim()
    .toLowerCase();

  /**
   * Get the list of approved users from Script Properties.
   * Separate the email addresses and remove extra spaces.
   */
  const authorizedUsers = (
    PropertiesService
      .getScriptProperties()
      .getProperty("AUTHORIZED_USERS") || ""
  )
    .split(",")
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);

  /**
   * Allow access only if the user's email is available
   * and matches one of the approved email addresses.
   */
  return (
    userEmail !== "" &&
    authorizedUsers.includes(userEmail)
  );
}

/**
 * Open the confirmation page when someone clicks
 * the link included in a Slack notification.
 *
 * Opening the page does not change anything in the database.
 */
function doGet(e) {

  /**
   * Check whether the person opening the link
   * is authorized to manage script status.
   */
  if (!isAuthorizedUser()) {
    return HtmlService.createHtmlOutput(
      "You are not authorized to manage script status."
    );
  }

  /**
   * Get the script name and function name
   * from the parameters included in the URL.
   */
  const scriptName = e?.parameter?.scriptName;
  const functionName = e?.parameter?.functionName;

  /**
   * Display an error if either value is missing.
   */
  if (!scriptName || !functionName) {
    return HtmlService.createHtmlOutput(
      "Missing script name or function name."
    );
  }

  /**
   * Load the Confirmation.html file that displays
   * the options for leaving the script alone
   * or marking it inactive.
   */
  const template =
    HtmlService.createTemplateFromFile("Confirmation");

  /**
   * Pass the script details to the HTML page
   * so the user knows which script they're reviewing.
   */
  template.scriptName = scriptName;
  template.functionName = functionName;

  /**
   * Display the confirmation page with its title.
   */
  return template
    .evaluate()
    .setTitle("BPA-742 - Script Status Confirmation");
}

/**
 * Mark a script inactive after the user confirms
 * their decision on the confirmation page.
 *
 * The script name and function name are used together
 * because they make up the table's primary key.
 */
function markScriptInactive(scriptName, functionName) {

  /**
   * Set the database table and schema
   * where the script information is stored.
   */
  const table = "Team_TECH_BPA.script_tracker";
  const schema = "Team_TECH_BPA";

  /**
   * Make sure the user has permission
   * before allowing any database changes.
   */
  if (!isAuthorizedUser()) {
    throw new Error(
      "You are not authorized to mark scripts inactive."
    );
  }

  /**
   * Make sure both values were provided
   * so we can identify the correct script.
   */
  if (!scriptName || !functionName) {
    throw new Error(
      "Missing script name or function name."
    );
  }

  /**
   * Open a read-write database connection
   * because we're updating an existing record.
   */
  const connection = Database.getReadWriteSQLConnection(schema);

  try {

    /**
     * Prepare the SQL statement that marks the script inactive
     * and records when the change was made.
     *
     * Only update the matching script if it's still active.
     */
    const statement = connection.prepareStatement(
      `
        UPDATE ${table}
        SET is_active = FALSE,
            inactive_date = NOW()
        WHERE name = ?
          AND function_name = ?
          AND is_active = TRUE
      `
    );

    try {

      /**
       * Add the script name and function name
       * to the prepared SQL statement.
       */
      statement.setString(1, scriptName);
      statement.setString(2, functionName);

      /**
       * Run the update and check how many records were changed.
       */
      const updatedRows = statement.executeUpdate();

      /**
       * If no records were updated, the script may already
       * be inactive or the provided details may not match.
       */
      if (updatedRows === 0) {
        return (
          "No active matching script was found. " +
          "It may already be inactive."
        );
      }

      /**
       * Let the user know the script was successfully
       * marked inactive in the database.
       */
      return (
        `Successfully marked ${scriptName} | ` +
        `${functionName} inactive.`
      );

    } finally {

      /**
       * Close the prepared statement when we're finished,
       * even if the update fails.
       */
      statement.close();
    }

  } finally {

    /**
     * Always close the database connection
     * to avoid leaving unused connections open.
     */
    connection.close();
  }
}

/**
 * Test BPA-742 using the same testing approach as BPA-736.
 *
 * Test mode logs the Slack notifications instead of sending them.
 * It does not make changes to the database.
 */
function test() {

  /**
   * Turn on test mode before running the monitoring function.
   */
  Test.setForceTest(true);

  try {

    /**
     * Run the three-day inactivity check
     * and display the results in the execution log.
     */
    Logger.log(
      checkThreeDaysNotRunning()
    );

  } finally {

    /**
     * Turn test mode off when the check finishes,
     * even if an error occurs.
     */
    Test.setForceTest(false);
  }
}