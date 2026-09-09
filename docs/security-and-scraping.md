# Research privacy and scraping boundaries

## Implemented

Encrypted experiment exports use Web Crypto AES-256-GCM, with a random 16-byte salt, random 12-byte nonce, and PBKDF2-SHA256 at 600,000 iterations. The format identifier is authenticated as additional data. Passphrases stay in browser memory and clear after successful encrypted export or import. They are not sent to Python or stored by the app. Each encrypted file contains only encryption metadata and ciphertext; the downloaded filename does not include the experiment title.

Import rejects unsupported parameters and oversize payloads before deriving a key. Decrypted data still passes the normal experiment schema validation. A wrong password or modified ciphertext fails authentication. Use a strong, unique passphrase: file holders can attempt offline password guessing. There is no password recovery. This implementation has regression tests but no independent security audit.

## Not encrypted

Browser history, the active page, plain JSON exports, and local process memory remain plaintext. Importing an encrypted record saves its decrypted contents into the existing plaintext browser history. Encryption protects the exported file, not the whole workspace or a compromised device. Do not treat this as an encrypted notebook vault.

## Scraping

Any source code, explanation, or asset delivered to a public browser can be copied. Bundling, minification, disabling right-click, and shipping a decryption key with JavaScript do not provide confidentiality. robots.txt and noindex are crawler preferences, not access controls.

For deployment, keep proprietary computation and restricted datasets on an authenticated server. Authorize each request and resource, enforce per-account quotas and rate limits, monitor abuse without collecting private research content, and use HTTPS. A public showcase can remain separate from a private research workspace. An authorized user can still copy content they can view; controls reduce bulk abuse rather than eliminate copying.

The present service is loopback-only, with input restrictions and bounded workers. It has no public authentication, billing, WAF, or distributed rate limiter. Do not expose the development server as the production backend. Keep the source repository private if source confidentiality is required; this document does not change repository visibility.

Sources: [Web Crypto key derivation](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey), [Google on robots.txt limitations](https://developers.google.com/search/docs/crawling-indexing/robots/intro).
