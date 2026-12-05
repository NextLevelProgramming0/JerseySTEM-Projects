# Mark Scripts as Inactive

## Overview

Mark Scripts as Inactive (BPA-742) is a Google Apps Script and MySQL project developed for JerseySTEM's **Tech Business Process Automation (Tech.BPA)** team.

It gives authorized team members a way to update the script tracker from a Slack alert when an automation has been retired. The project builds on the [Script Tracker Monitor](../../Script-Tracker-Monitor/) workflow by adding a confirmation page and a database update.

---

## Features

- Finds active script and function pairs whose last successful execution was more than three days ago.
- Sends Slack alerts with links to review each affected script and function.
- Checks the signed-in user's email against an allowlist before displaying the confirmation page and again before writing to the database.
- Records when a tracker entry is marked inactive.
- Provides a test mode that logs Slack messages for review.

---

## Technologies

- Google Apps Script and JavaScript
- HTML and CSS
- MySQL and parameterized SQL
- Slack and JerseySTEM's shared automation libraries

---

## Input and Output

The project reads from `Team_TECH_BPA.script_tracker`.

| Field | Role |
| --- | --- |
| `name` and `function_name` | Identify the tracker entries selected for review. |
| `last_success` | Determines whether an active entry meets the alert threshold. |
| `is_active` | Filters active entries and is set to false after confirmation. |
| `inactive_date` | Stores the database timestamp for a successful update. |

---

## How It Works

1. A scheduled Apps Script run queries the tracker for active entries past the three-day threshold.
2. The script posts Slack alerts with links to the Apps Script web app. Each link identifies a script and function.
3. An authorized user opens the confirmation page and reviews the selected entry. Canceling leaves the tracker unchanged.
4. On confirmation, the server checks authorization again and updates matching active rows using a parameterized query. The page reports whether an update was applied.

The web app uses the `BPA742_WEB_APP_URL` and `AUTHORIZED_USERS` script properties for link generation and access checks.

---

## Project Files

| File | Purpose |
| --- | --- |
| [BPA-742.gs](BPA-742.gs) | Queries the tracker, sends alerts, checks authorization, and updates tracker rows. |
| [Confirmation.html](Confirmation.html) | Renders the confirmation page and displays the update result. |
| [appsscript.json](appsscript.json) | Declares Apps Script runtime settings and library dependencies. |
| [Tracker SQL](Add_Team_TECH_BPA.script_tracker_Table_Features.mysql.sql) | Contains a rollback statement that drops `is_active` and `inactive_date`. Both columns are required at runtime. |

---

## Purpose

The project gives the Tech.BPA team a way to distinguish retired automation from active scripts that need investigation. Marking an entry inactive changes its tracker status. It leaves the underlying script and its triggers intact.

---

## Author

**Darius Quick**

Contributor to JerseySTEM's **Tech Business Process Automation (Tech.BPA)** team.
