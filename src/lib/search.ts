/** "contains" pattern for ilike. Wildcards, quotes and backslashes become `_` (any one character), so input can't change the filter. */
export const likePattern = (q: string) => `%${q.trim().replace(/[\\%_*"]/g, '_')}%`;
