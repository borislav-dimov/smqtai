/** Error text without emails or numbers (amounts, card and receipt numbers), so crash reports hold no personal data. */
export const scrub = (message: string) => message.replace(/\S+@\S+/g, '#').replace(/\d+/g, '#').slice(0, 300);

/** Only the code locations of a stack trace; its first lines repeat the error text. */
export const frames = (stack = '') =>
  stack
    .split('\n')
    .filter((l) => /^\s+at /.test(l))
    .join('\n')
    .slice(0, 3000);
