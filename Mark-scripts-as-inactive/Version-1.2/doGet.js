/**
- Build a link to BPA-742's confirmation page.
- The link includes the script name and function name
- so the correct script can be identified.
 */
function getScriptLink(scriptName, functionName) {

  /**
- Get the Web App URL saved in the project's Script Properties.
   */
  const webAppUrl = PropertiesService
    .getScriptProperties()
    .getProperty("BPA742_WEB_APP_URL");

  /**
- Stop the process if the Web App URL hasn't been configured.
   */
  if (!webAppUrl) {
    throw new Error(
      "Missing BPA742_WEB_APP_URL script property."
    );
  }

  /**
- Check whether the URL already contains parameters
- so we know which separator to use.
   */
  const separator = webAppUrl.includes("?") ? "&" : "?";

  /**
- Add the script name and function name to the URL.
- Encoding the values makes sure special characters
- don't cause problems with the link.
   */
  return (
    webAppUrl +
    separator +
    "scriptName=" + encodeURIComponent(scriptName) +
    "&functionName=" + encodeURIComponent(functionName)
  );
}

/**
- Check whether the current user has permission
- to update a script's status.
 */
function isAuthorizedUser() {

  /**
- Get the signed-in user's email address and
- format it so it can be compared consistently.
   */
  const userEmail = Session
    .getActiveUser()
    .getEmail()
    .trim()
    .toLowerCase();

  /**
- Get the list of approved users from Script Properties.
- Separate the email addresses and remove extra spaces.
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
- Allow access only if the user's email is available
- and matches one of the approved email addresses.
   */
  return (
    userEmail !== "" &&
    authorizedUsers.includes(userEmail)
  );
}

/**
- Open the confirmation page when someone clicks
- the link included in a Slack notification.
 *
- Opening the page does not change anything in the database.
 */
function doGet(e) {

  /**
- Check whether the person opening the link
- is authorized to manage script status.
   */
  if (!isAuthorizedUser()) {
    return HtmlService.createHtmlOutput(
      "You are not authorized to manage script status."
    );
  }

  /**
- Get the script name and function name
- from the parameters included in the URL.
   */
  const scriptName = e?.parameter?.scriptName;
  const functionName = e?.parameter?.functionName;

  /**
- Display an error if either value is missing.
   */
  if (!scriptName || !functionName) {
    return HtmlService.createHtmlOutput(
      "Missing script name or function name."
    );
  }

  /**
- Load the Confirmation.html file that displays
- the options for leaving the script alone
- or marking it inactive.
   */
  const template =
    HtmlService.createTemplateFromFile("Confirmation");

  /**
- Pass the script details to the HTML page
- so the user knows which script they're reviewing.
   */
  template.scriptName = scriptName;
  template.functionName = functionName;

  /**
- Display the confirmation page with its title.
   */
  return template
    .evaluate()
    .setTitle("BPA-742 - Script Status Confirmation");
}

/**
- Mark a script inactive after the user confirms
- their decision on the confirmation page.
 *
- The script name and function name are used together
- because they make up the table's primary key.
 */
function markScriptInactive(scriptName, functionName) {

  /**
- Set the database table and schema
- where the script information is stored.
   */
  const table = "Team_TECH_BPA.script_tracker";
  const schema = "Team_TECH_BPA";

  /**
- Make sure the user has permission
- before allowing any database changes.
   */
  if (!isAuthorizedUser()) {
    throw new Error(
      "You are not authorized to mark scripts inactive."
    );
  }

  /**
- Make sure both values were provided
- so we can identify the correct script.
   */
  if (!scriptName || !functionName) {
    throw new Error(
      "Missing script name or function name."
    );
  }

  /**
- Open a read-write database connection
- because we're updating an existing record.
   */
  const connection = Database.getReadWriteSQLConnection(schema);

  try {

    /**
- Prepare the SQL statement that marks the script inactive
- and records when the change was made.
     *
- Only update the matching script if it's still active.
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
- Add the script name and function name
- to the prepared SQL statement.
       */
      statement.setString(1, scriptName);
      statement.setString(2, functionName);

      /**
- Run the update and check how many records were changed.
       */
      const updatedRows = statement.executeUpdate();

      /**
- If no records were updated, the script may already
- be inactive or the provided details may not match.
       */
      if (updatedRows === 0) {
        return (
          "No active matching script was found. " +
          "It may already be inactive."
        );
      }

      /**
- Let the user know the script was successfully
- marked inactive in the database.
       */
      return (
        `Successfully marked ${scriptName} | ` +
        `${functionName} inactive.`
      );

    } finally {

      /**
- Close the prepared statement when we're finished,
- even if the update fails.
       */
      statement.close();
    }

  } finally {

    /**
- Always close the database connection
- to avoid leaving unused connections open.
     */
    connection.close();
  }
}