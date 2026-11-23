export function getThemeIconAccess(
  isPremiumTheme: boolean,
  isPremiumUser: boolean,
  subscriptionLoading: boolean,
) {
  if (subscriptionLoading) return 'loading';
  if (isPremiumUser) return 'subscription';
  return isPremiumTheme ? 'locked' : 'rewarded';
}
