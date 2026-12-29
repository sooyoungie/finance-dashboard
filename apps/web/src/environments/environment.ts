export const environment = {
  production: false,
  // API base; override in deployment builds
  apiUrl: 'http://localhost:3000/api/v1',
  /**
   * GA4 measurement ID, or null to disable analytics entirely (local dev,
   * tests). Set as a build-time value so a missing ID never ships a dead
   * script tag to production.
   */
  gaMeasurementId: null as string | null,
};
