/**
- BPA-742 - Mark Script Inactive
 *
- Based on BPA-736's checkThreeDaysNotRunning.js.
 */

function runMarkScriptInactive(e) {
  Runner.run(
    "Provide an option to mark MySQL scripts inactive",
    () => checkThreeDaysNotRunning(e),
    e
  );
}

/**
- Set the database table and Slack channel we'll be working with.
 */
function checkThreeDaysNotRunning(e) {
  const table = "Team_TECH_BPA.script_tracker";
  const schema = "Team_TECH_BPA";
  const slackChannel = "automation-errors";

  /**
- Open a read-only connection since we're only checking script activity.
   */
  const connection = Database.getReadOnlySQLConnection(schema);

  /**
- Find scripts that haven't run successfully in the last three days
- and haven't already been marked as inactive.
   */
  try {
    const inactiveScriptResults = Database.bulkRead(
      connection,
      `
        SELECT *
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
- Store the scripts we found so we can send a notification for each one.
     */
    const threeDaysNotRunning = [];
    let count = 0;

    /**
- Go through the results and save the details for each script.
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
- Keep track of how many Slack notifications are actually sent.
     */
    let notificationCount = 0;

    /**
- Only send notifications if we found scripts that need attention.
     */
    if (threeDaysNotRunning.length > 0) {

      /**
- Send a separate Slack message for each script.
       */
      for (const scriptInfo of threeDaysNotRunning) {
        try {

          /**
- Create a link where someone can choose to leave the script
- alone or mark it as inactive.
           */
          const scriptLink = getScriptLink(
            scriptInfo.name,
            scriptInfo.functionName
          );

          /**
- Include the script name, function name, and confirmation link.
           */
          const slackMessage =
            `Name: ${scriptInfo.name}\n` +
            `Function: ${scriptInfo.functionName}\n` +
            `<${scriptLink}>`;

          /**
- During testing, log the message instead of posting it to Slack.
           */
          if (Test.isTest()) {
            Logger.log(
              `Post to ${slackChannel}:\n${slackMessage}`
            );
          } else {

            /**
- Send the message to Slack and update the notification count.
             */
            Slack.postMessageToChannel(
              slackChannel,
              slackMessage
            );

            notificationCount += 1;
          }

        } catch (error) {

          /**
- Log any issues with a notification and move on to the next script.
           */
          Logger.log(
            `❌ Error sending report to slack channel ` +
            `${slackChannel}: ${error.message}`
          );
        }
      }
    }

    /**
- Record how many notifications were sent once everything is finished.
     */
    if (notificationCount > 0) {
      Logger.log(
        `Sent ${notificationCount} notifications to ${slackChannel}`
      );
    }

    /**
- Return a summary of how many scripts were found.
     */
    return (
      `Found ${count} active scripts that have not ` +
      `run successfully for 3 or more days`
    );

  } finally {

    /**
- Always close the database connection, even if something goes wrong.
     */
    connection.close();
  }
}

/**
- Test BPA-742 using the same testing approach as BPA-736.
 *
- Test mode logs the Slack notifications instead of sending them.
- It does not make changes to the database.
 */
function test() {

  /**
- Turn on test mode before running the monitoring function.
   */
  Test.setForceTest(true);

  try {

    /**
- Run the three-day inactivity check
- and display the results in the execution log.
     */
    Logger.log(
      checkThreeDaysNotRunning()
    );

  } finally {

    /**
- Turn test mode off when the check finishes,
- even if an error occurs.
     */
    Test.setForceTest(false);
  }
}