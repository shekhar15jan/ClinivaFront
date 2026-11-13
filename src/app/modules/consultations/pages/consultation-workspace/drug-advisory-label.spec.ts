import html from './consultation-workspace.html?raw';

/** The drug warnings are decision support from an unreviewed starter list; the screen must say so (v1.0 decision). */
describe('consultation workspace: drug-safety advisory label', () => {
  it('states in the allergy panel that the warnings are advisory and the list is not clinician-reviewed', () => {
    expect(html).toContain('id="drug-advisory-note"');
    expect(html).toMatch(/Advisory only[\s\S]*no clinician has reviewed/);
  });

  it('repeats it inside the warning panel', () => {
    const panel = html.slice(html.indexOf('id="safety-panel"'));
    expect(panel).toMatch(/Advisory only, from a starter list a clinician has not reviewed/);
  });
});
