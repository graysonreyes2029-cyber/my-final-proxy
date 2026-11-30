export default async function handler(req, res) {
  const targetOrigin = 'https://tiktok.com';
  const proxyHost = req.headers['x-forwarded-host'] || req.headers.host;
  const proxyOrigin = `https://${proxyHost}`;

  // Build target URL
  const targetUrl = new URL(req.url, targetOrigin);

  try {
    // Forward headers while spoofing the host and origin
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (!['host', 'connection', 'content-length'].includes(key.toLowerCase())) {
        headers.set(key, value);
      }
    }
    headers.set('Host', '://tiktok.com');
    headers.set('Origin', targetOrigin);
    headers.set('Referer', `${targetOrigin}/`);
    headers.set(
      'User-Agent',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    );

    const response = await fetch(targetUrl.toString(), {
      method: req.method,
      headers,
      redirect: 'manual',
    });

    // Handle redirects so they stay on your Vercel domain
    if ([301, 302, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (location) {
        const rewrittenLocation = location.replace(/https?:\/\/(www\.)?tiktok\.com/g, proxyOrigin);
        res.setHeader('Location', rewrittenLocation);
        return res.status(response.status).end();
      }
    }

    // Copy safe response headers & strip iframe/security blocks
    response.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (!['content-encoding', 'content-length', 'transfer-encoding', 'content-security-policy', 'x-frame-options'].includes(lowerKey)) {
        res.setHeader(key, value);
      }
    });

    const contentType = response.headers.get('content-type') || '';

    // Rewrite links inside HTML, JS, and JSON responses
    if (contentType.includes('text/') || contentType.includes('javascript') || contentType.includes('json')) {
      let text = await response.text();
      text = text.replace(/https?:\/\/(www\.)?tiktok\.com/g, proxyOrigin);
      return res.status(response.status).send(text);
    }

    // Stream binary files (images, fonts, videos) directly
    const arrayBuffer = await response.arrayBuffer();
    return res.status(response.status).send(Buffer.from(arrayBuffer));

  } catch (error) {
    return res.status(500).send(`Proxy Error: ${error.message}`);
  }
}
