/**
 * Services the site knows by name. `on` finds them on a statement, `cancel` is the service's own page. Every address here
 * was opened on 2026-12-23 and showed the cancelling help or the account's sign-in; a service without one gets a web search.
 */
const s = (id, name, on, kind, cancel) => ({ id, name, on, kind, cancel });
export const SERVICES = [
  s('netflix', 'Netflix', /netflix/i, 'video', 'https://help.netflix.com/en/node/407'),
  s('spotify', 'Spotify', /spotify/i, 'music', 'https://support.spotify.com/us/article/cancel-premium/'),
  s('disney', 'Disney+', /disney\s?(plus|\+)|disneyplus/i, 'video', 'https://help.disneyplus.com/article/disneyplus-cancel'),
  s('hulu', 'Hulu', /\bhulu\b|hlu\*/i, 'video', 'https://help.hulu.com/article/hulu-cancel-hulu'),
  s('hbomax', 'HBO Max', /hbo\s?max|\bmax\.com|help\.max/i, 'video'),
  s('peacock', 'Peacock', /peacock/i, 'video', 'https://www.peacocktv.com/help/article/cancellation'),
  s('paramount', 'Paramount+', /paramount/i, 'video'),
  s('crunchyroll', 'Crunchyroll', /crunchyroll/i, 'video'),
  s('youtube', 'YouTube Premium', /youtube\s?(premium|tv|music|member)?/i, 'video', 'https://support.google.com/youtube/answer/6308278'),
  s('prime', 'Amazon Prime', /amazon\s?prime|prime\s?(video|membership)|amzn\s?prime|^prime$/i, 'shopping', 'https://www.amazon.com/mc/pipelines/cancellation'),
  s('audible', 'Audible', /audible/i, 'books', 'https://www.audible.com/account/overview'),
  s('kindle', 'Kindle Unlimited', /kindle\s?(unltd|unlimited|svcs)/i, 'books', 'https://www.amazon.com/kindle-dbs/ku/ku-central'),
  s('apple', 'Apple', /apple\.com\/?\s?bill|apple\s?services|itunes|apple\s?(music|tv|one|arcade)|icloud|^apple$/i, 'apps', 'https://support.apple.com/en-us/118428'),
  s('googleone', 'Google One', /google\s?\*?\s?(one|storage)/i, 'storage', 'https://one.google.com/settings'),
  s('googleplay', 'Google Play', /google\s?\*?\s?play|google\s?\*/i, 'apps', 'https://play.google.com/store/account/subscriptions'),
  s('adobe', 'Adobe', /adobe/i, 'work', 'https://account.adobe.com/plans'),
  s('microsoft', 'Microsoft', /microsoft|msbill|xbox|office\s?365/i, 'work', 'https://account.microsoft.com/services'),
  s('dropbox', 'Dropbox', /dropbox/i, 'storage', 'https://help.dropbox.com/plans/downgrade-dropbox-individual-plans'),
  s('chatgpt', 'ChatGPT', /openai|chatgpt/i, 'work', 'https://help.openai.com/en/articles/7232927-canceling-your-chatgpt-subscription'),
  s('claude', 'Claude', /anthropic|claude\.?ai|^claude$/i, 'work'),
  s('notion', 'Notion', /notion(?!al)/i, 'work', 'https://www.notion.com/help/upgrade-or-downgrade-your-plan'),
  s('canva', 'Canva', /canva\b/i, 'work'),
  s('grammarly', 'Grammarly', /grammarly/i, 'work', 'https://account.grammarly.com/subscription'),
  s('zoom', 'Zoom', /zoom\.(us|com)|zoom\s?video/i, 'work', 'https://zoom.us/billing'),
  s('github', 'GitHub', /github/i, 'work'),
  s('linkedin', 'LinkedIn Premium', /linkedin/i, 'work'),
  s('nyt', 'The New York Times', /ny\s?times|new\s?york\s?times|nytimes/i, 'news', 'https://help.nytimes.com/hc/en-us/articles/360003499613-Cancel-your-subscription'),
  s('wsj', 'The Wall Street Journal', /\bwsj\b|wall\s?st(reet)?\s?journal|d\s?j\*wsj/i, 'news'),
  s('wapo', 'The Washington Post', /washington\s?post|washpost/i, 'news'),
  s('patreon', 'Patreon', /patreon/i, 'news', 'https://www.patreon.com/settings/memberships'),
  s('siriusxm', 'SiriusXM', /sirius\s?xm|siriusxm/i, 'music', 'https://www.siriusxm.com/help/manage-or-cancel-service'),
  s('playstation', 'PlayStation Plus', /playstation|sony\s?interactive/i, 'games'),
  s('nintendo', 'Nintendo Switch Online', /nintendo/i, 'games'),
  s('planetfitness', 'Planet Fitness', /planet\s?fit/i, 'health'),
  s('peloton', 'Peloton', /peloton/i, 'health'),
  s('strava', 'Strava', /strava/i, 'health'),
  s('headspace', 'Headspace', /headspace/i, 'health'),
  s('calm', 'Calm', /\bcalm(\.com| app| premium)|^calm$/i, 'health'),
  s('duolingo', 'Duolingo', /duolingo/i, 'learning'),
  s('hellofresh', 'HelloFresh', /hello\s?fresh/i, 'food'),
  s('dashpass', 'DashPass', /dash\s?pass/i, 'food', 'https://help.doordash.com/consumers/s/article/How-do-I-cancel-my-DashPass-subscription'),
  s('instacart', 'Instacart+', /instacart\s?(\+|plus|subscription|membership)/i, 'food'),
  s('uberone', 'Uber One', /uber\s?\*?\s?one\b/i, 'food'),
  s('walmart', 'Walmart+', /walmart\s?(\+|plus)|wal-?mart\s?\+|wmt\s?plus/i, 'shopping', 'https://www.walmart.com/plus/account'),
  s('nordvpn', 'NordVPN', /nord\s?(vpn|\*)|nordvpn/i, 'work'),
  s('expressvpn', 'ExpressVPN', /express\s?vpn/i, 'work', 'https://www.expressvpn.com/support/manage-account/cancel-expressvpn-subscription/'),
  s('1password', '1Password', /1password|agilebits/i, 'work'),
];
export const serviceById = (id) => SERVICES.find((x) => x.id === id) ?? null;
export const serviceIn = (text) => SERVICES.find((x) => x.on.test(text) || x.name.toLowerCase() === text.trim().toLowerCase()) ?? null;
/** The service's own page, or a web search that names only the service. */
export function cancelLink(item) {
  const known = serviceById(item.service);
  if (known?.cancel) return { url: known.cancel, own: true };
  return { url: `https://duckduckgo.com/?q=${encodeURIComponent(`how to cancel ${item.name} subscription`)}`, own: false };
}
