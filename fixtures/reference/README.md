# Service adapters

Example adapters that read and write the records of Jira, ClickUp, monday, and Asana as flowact fields. They are not part of the `flowact` package: the library knows no service, and an app writes the adapter it needs. The demo and the tests use these, and they are a starting point for your own.

The records are in [`fixtures/contracts`](../contracts), one folder per service. Their field names and formats follow the public API of the service, and every name, id, and date is made up.

| Service | Exports |
|---|---|
| Jira | `jiraIssueFields(options)` and `jiraSprintFields` for dates and durations, `jiraUsers(issues)`, `jiraAssignee(users)`, `jiraIssueLinks(added)` for links, `jiraChanges(issueId, histories)` for the changelog |
| ClickUp | `clickupTaskFields(options)`, `clickupTaskOrder` for the board order, `clickupUsers(tasks)`, `clickupAssignees(users)`, `clickupRelations`, `clickupStatusChanges(taskId, history)`, `clickupWebhookChanges(payloads)` |
| monday | `mondayColumn(id, part)` for the time inside a column value, `mondayTracked` for durations, `mondayPeople(id)`, `mondayCalendar(data)` for a work schedule, `mondayDependency(id)`, `mondayChanges(logs)` |
| Asana | `asanaTaskFields`, `asanaCustomDate(gid)`, `asanaTaskUpdate(before, after)` for the body of an update request, `asanaUsers(tasks)`, `asanaAssignee(users)`, `asanaRelations`, `asanaChanges(taskGid, stories)` |
| Graph edges | `jiraEdges(store)`, `clickupEdges(store)`, and `asanaEdges(store)`, read only. monday uses `listEdges` with `mondayDependency` |

- A write changes only the field it is for, and its paired field where the service needs both.
- A relation keeps the link kind of the service in `kind`. A kind the service does not accept throws a `RangeError`. A link to a record that is not loaded stays in place.
- A change history comes out as a list of `FieldChange` in time order, with the entries that could not be read beside it.
- `readFixture(service, file)` comes from `@flowact/reference/node`, so `node:fs` stays out of a browser bundle.
