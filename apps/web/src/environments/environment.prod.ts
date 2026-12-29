export const environment = {
  production: true,
  apiUrl: 'https://finance-dashboard-api-zeta.vercel.app/api/v1',
  // Rewritten by scripts/set-ga-id.mjs at build time from the
  // GA_MEASUREMENT_ID environment variable; absent means analytics stays off,
  // never a broken tag.
  gaMeasurementId: null,
};
