import { MOCK_BACKEND_PROVIDERS } from './mock-providers';

// The default (production, staging, development) build must never carry the fake backend; only the e2e build swaps this file.
describe('MOCK_BACKEND_PROVIDERS', () => {
  it('is empty in every build except e2e', () => {
    expect(MOCK_BACKEND_PROVIDERS.length).toBe(0);
  });
});
