// Single source of truth for branding: rename the app here.
export const brand = {
  name: 'смятай.',
  // Stores, deep links and package names accept ASCII only, hence the transliteration.
  slug: 'smqtai',
  scheme: 'smqtai',
  tagline: { en: 'Make every cent count.', bg: 'Всеки цент има значение.' },
  bundleId: 'app.smqtai.mobile',
  iconBackground: '#4A62CF',
  // Public: shown in the privacy policy.
  contactEmail: 'broiappbg@gmail.com',
} as const;
