import { patientPortalRoutes } from './patient-portal-routing.module';

describe('patient portal route titles (CLIN-R7-03)', () => {
  it('gives every patient page its own title in the form "<Page> - Cliniva"', () => {
    const pages = patientPortalRoutes.filter((r) => r.path && r.path !== '');
    expect(pages.length).toBeGreaterThan(0);
    for (const route of pages) {
      expect(route.title, `route ${route.path}`).toMatch(/^.+ - Cliniva$/);
    }
  });

  it('does not repeat one title across pages', () => {
    const titles = patientPortalRoutes.filter((r) => r.title).map((r) => r.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
