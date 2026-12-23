import { readdir, copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(projectRoot, 'dist', 'assets');
const archiveDir = path.join(projectRoot, 'dist', 'assets_archive');

async function main() {
  try {
    const files = await readdir(assetsDir);
    
    const currentIndexJs = files.find(f => f.startsWith('index-') && f.endsWith('.js'));
    const currentIndexCss = files.find(f => f.startsWith('index-') && f.endsWith('.css'));
    const currentVendorIcons = files.find(f => f.startsWith('vendor-icons-') && f.endsWith('.js'));
    const currentCommandPalette = files.find(f => f.startsWith('CommandPalette-') && f.endsWith('.js'));

    console.log('[Preserve Assets] Current build assets:', {
      currentIndexJs,
      currentIndexCss,
      currentVendorIcons,
      currentCommandPalette,
    });

    // Known transitional hashes cached by edge proxies / Cloudflare
    const legacyAliases = [
      { target: 'index-DpTFbKvD.js', source: currentIndexJs },
      { target: 'index-BzYjhvRj.css', source: currentIndexCss },
      { target: 'index-9B7SCdIP.js', source: currentIndexJs },
      { target: 'index-CAlOJpiR.js', source: currentIndexJs },
      { target: 'index-B7o333vR.css', source: currentIndexCss },
      { target: 'index-cbFCY68w.js', source: currentIndexJs },
      { target: 'index-BmFJAkRC.css', source: currentIndexCss },
      { target: 'index-CqAvLqyg.js', source: currentIndexJs },
      { target: 'index-D226ZpxM.css', source: currentIndexCss },
      { target: 'index-DyqGnnkG.js', source: currentIndexJs },
      { target: 'index-CsQ-gr-m.css', source: currentIndexCss },
      { target: 'index-B_2jNOu0.js', source: currentIndexJs },
      { target: 'index-D6KhSLO5.css', source: currentIndexCss },
      { target: 'vendor-icons-C2Cp0NJB.js', source: currentVendorIcons },
      { target: 'vendor-icons-IYWEot1n.js', source: currentVendorIcons },
      { target: 'CommandPalette-BPsAVxhB.js', source: currentCommandPalette },
      { target: 'CommandPalette-CZIGBYN_.js', source: currentCommandPalette },
      { target: 'CommandPalette-DvXru4Sp.js', source: currentCommandPalette },
    ];

    for (const alias of legacyAliases) {
      if (alias.source && alias.target !== alias.source) {
        const srcPath = path.join(assetsDir, alias.source);
        const dstPath = path.join(assetsDir, alias.target);
        await copyFile(srcPath, dstPath);
        console.log(`[Preserve Assets] Created fallback alias: ${alias.target} -> ${alias.source}`);
      }
    }

    // Ensure assets archive directory exists
    await mkdir(archiveDir, { recursive: true });

    // Backup current files into archive
    for (const file of files) {
      await copyFile(path.join(assetsDir, file), path.join(archiveDir, file));
    }

    console.log('[Preserve Assets] Asset resilience setup complete.');
  } catch (err) {
    console.error('[Preserve Assets] Error preserving assets:', err);
    process.exit(1);
  }
}

main();
