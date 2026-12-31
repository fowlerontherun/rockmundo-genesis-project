// These historical files use standalone -- lines for explanatory prose.
// Keep function bodies, dynamic SQL strings and trailing inline text visible.
export const migrationSql = (source: string) => source.replace(/^[ \t]*--[^\r\n]*/gm, "");

// Match an entire relation or alias, including quoted and spaced forms.
export const invalidSongOwner = /(?:^|[^\w$])"?(?:songs|s)"?\s*\.\s*"?user_id"?(?![\w$])/i;
