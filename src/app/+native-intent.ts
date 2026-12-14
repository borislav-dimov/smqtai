/** Photos and PDFs shared into the app arrive as a special link; the Scan tab picks them up. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return path.includes('://expo-sharing') ? '/scan' : path;
}
