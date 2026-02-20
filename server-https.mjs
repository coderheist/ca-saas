// Custom HTTPS server for Next.js
// Usage: node server-https.mjs

import { createServer } from 'https';
import next from 'next';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

// Certificate paths
const certsDir = path.join(__dirname, 'certificates');
const keyPath = path.join(certsDir, 'localhost-key.pem');
const certPath = path.join(certsDir, 'localhost.pem');

// Generate self-signed certificate if not exists
function generateCertificates() {
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    console.log('✓ Certificates found');
    return;
  }

  console.log('⚙ Generating self-signed certificates...');
  
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true });
  }

  // Generate using OpenSSL (if available) or Node.js crypto
  try {
    // Try OpenSSL first (commonly available)
    execSync(`openssl req -x509 -newkey rsa:2048 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/CN=localhost"`, {
      stdio: 'ignore'
    });
    console.log('✓ Certificates generated with OpenSSL');
  } catch (e) {
    // Fallback: generate with Node.js crypto
    console.log('OpenSSL not found, generating with Node.js crypto...');
    generateWithNodeCrypto();
  }
}

function generateWithNodeCrypto() {
  const { generateKeyPairSync, createSign, createHash } = await import('crypto');
  
  // Generate RSA key pair
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });

  // For a proper self-signed certificate, we'd need more complex code
  // This is a simplified version - recommend using mkcert for production-like certs
  console.log('⚠ For best results, install mkcert: https://github.com/FiloSottile/mkcert');
  
  // Save keys in PEM format
  fs.writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  
  // Note: Creating a proper X.509 certificate requires more work
  // Falling back to a pre-generated test certificate
  throw new Error('Please install OpenSSL or mkcert for HTTPS certificates');
}

async function main() {
  try {
    generateCertificates();
  } catch (err) {
    console.error('\n❌ Failed to generate certificates.');
    console.log('\nOptions to enable HTTPS:\n');
    console.log('1. Install mkcert (recommended):');
    console.log('   - Download from: https://github.com/FiloSottile/mkcert/releases');
    console.log('   - Run as Administrator: mkcert -install');
    console.log('   - Then: npm run dev:https\n');
    console.log('2. Install OpenSSL:');
    console.log('   - Download from: https://slproweb.com/products/Win32OpenSSL.html');
    console.log('   - Add to PATH and run this script again\n');
    console.log('3. Use HTTP for local development (less secure but works):');
    console.log('   - npm run dev\n');
    process.exit(1);
  }

  const app = next({ dev, hostname, port });
  const handle = app.getRequestHandler();

  await app.prepare();

  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  createServer(httpsOptions, async (req, res) => {
    try {
      const url = new URL(req.url, `https://${hostname}:${port}`);
      const parsedUrl = { pathname: url.pathname, query: Object.fromEntries(url.searchParams) };
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('Internal server error');
    }
  })
    .once('error', (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`\n  ▲ Next.js 14.1.0`);
      console.log(`  - Local:        https://${hostname}:${port}`);
      console.log(`  - HTTPS:        ✓ Enabled`);
      console.log(`\n  ⚠ Your browser may show a security warning.`);
      console.log(`    Click "Advanced" → "Proceed to localhost" to continue.\n`);
    });
}

main();
