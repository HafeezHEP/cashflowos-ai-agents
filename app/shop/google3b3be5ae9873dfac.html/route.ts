// Proves to Google Search Console that the shop is ours. Keep it: removing it ends the verification.
export const GET = () => new Response('google-site-verification: google3b3be5ae9873dfac.html', { headers: { 'content-type': 'text/html; charset=utf-8' } })
