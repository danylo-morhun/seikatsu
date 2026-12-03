// Who does a card: the user ("me") or Claude. Claude's cards are a queue it reads through MCP;
// they stay on the board but off the user's day (Today, morning push, reminders, Week plan, Google).

export const ASSIGNEES = ["me", "claude"] as const;
export type Assignee = (typeof ASSIGNEES)[number];

export const isAssignee = (value: unknown): value is Assignee =>
	typeof value === "string" && (ASSIGNEES as readonly string[]).includes(value);
