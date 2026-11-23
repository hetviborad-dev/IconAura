import { getThemeIconAccess } from '../src/services/themeIconAccess';

describe('Theme Detail icon access', () => {
  it.each([
    [false, false, false, 'rewarded'],
    [true, false, false, 'locked'],
    [false, true, false, 'subscription'],
    [true, true, false, 'subscription'],
    [false, false, true, 'loading'],
    [true, true, true, 'loading'],
  ] as const)(
    'uses the correct access for premium theme %s, premium user %s and subscription loading %s',
    (isPremiumTheme, isPremiumUser, subscriptionLoading, expected) => {
      expect(getThemeIconAccess(isPremiumTheme, isPremiumUser, subscriptionLoading)).toBe(expected);
    },
  );
});
