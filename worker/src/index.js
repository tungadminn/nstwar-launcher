/**
 * NSTWAR FiveM Metadata Proxy (Cloudflare Worker)
 *
 * 1. Intercepts `/heads/<cacheName>/<channel>` from NSTWAR.exe (FiveM bootstrapper):
 *    - Sets `x-amz-meta-bootstrap-version` to BOOTSTRAP_VERSION_OVERRIDE ("0") so
 *      FiveM's official bootstrapper updater does NOT overwrite NSTWAR.exe.
 *    - If CUSTOM_OVERRIDES is non-empty, fetches the upstream manifest XML, patches
 *      the specified `<ContentFile ... />` entries, computes the real SHA-256 of the
 *      patched XML, caches it in Cloudflare Cache API, and returns that real SHA-256
 *      in `x-amz-meta-branch-manifest`.
 * 2. Serves the patched XML manifest when NSTWAR.exe requests `/<h0:2>/<h2:2>/<sha256>`.
 * 3. Redirects (302) custom file hashes to your custom CDN/GitHub Release URL, and
 *    redirects all unmodified FiveM core files directly to official FiveM CDN.
 */

const DEFAULT_UPSTREAM = "https://cfx-content.akamaized.net/updates";

/**
 * Add any files you want to override or inject into `NSTWAR.app` here.
 * Run `scripts/hash-custom-file.ps1 -FilePath <file> -TargetName <name> -DownloadUrl <url>`
 * to generate an entry ready to paste below.
 *
 * Example:
 * {
 *   name: "citizen/ui.zip",
 *   size: 1234567,
 *   compressedSize: 1234567,
 *   sha1: "AABBCC...",   // 40-char uppercase hex
 *   sha256: "112233...", // 64-char uppercase hex
 *   url: "https://github.com/<user>/nstwar-launcher/releases/download/v1.0/ui.zip"
 * }
 */
const CUSTOM_OVERRIDES = [
  {
    name: "citizen/ui.zip",
    size: 967328,
    compressedSize: 967328,
    sha1: "A1FCDF506137F3FAB6B35F81017B10512771FFEA",
    sha256: "A4B757455375F9BD20649C5900EADED26F3D203732CE2C00D37CBB1F36A8A758",
    url: "https://github.com/tungadminn/nstwar-launcher/releases/download/v1.0/ui.zip",
  },
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function patchManifestXml(xmlText, overrides) {
  let result = xmlText;
  for (const file of overrides) {
    const entry = `<ContentFile Name="${file.name}" Size="${file.size}" CompressedSize="${file.compressedSize ?? file.size}" SHA1Hash="${file.sha1.toUpperCase()}" SHA256Hash="${file.sha256.toUpperCase()}" />`;
    const existingPattern = new RegExp(
      `<ContentFile\\s+Name="${escapeRegExp(file.name)}"[^>]*\\/>`,
      "g"
    );

    if (existingPattern.test(result)) {
      result = result.replace(existingPattern, entry);
    } else {
      result = result.replace("</ContentManifest>", `  ${entry}\n</ContentManifest>`);
    }
  }
  return result;
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function buildPatchedManifest(upstreamBase, origManifestHash) {
  const manifestUrl = `${upstreamBase}/${origManifestHash.slice(0, 2)}/${origManifestHash.slice(2, 4)}/${origManifestHash}`;
  const resp = await fetch(manifestUrl);
  if (!resp.ok) return null;
  const rawXml = await resp.text();
  const patchedXml = patchManifestXml(rawXml, CUSTOM_OVERRIDES);
  const patchedHash = await sha256Hex(patchedXml);
  return { patchedXml, patchedHash };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const upstreamBase = (env.UPSTREAM_BASE || DEFAULT_UPSTREAM).replace(/\/$/, "");
    const path = url.pathname;

    if (path === "/" || path === "/health") {
      return new Response(
        JSON.stringify(
          {
            service: "NSTWAR Metadata Proxy",
            status: "ok",
            upstream: upstreamBase,
            customOverridesCount: CUSTOM_OVERRIDES.length,
          },
          null,
          2
        ),
        { headers: { "content-type": "application/json; charset=utf-8" } }
      );
    }

    // 1. `/heads/<cacheName>/<channel>`
    if (path.startsWith("/heads/")) {
      const upstreamUrl = `${upstreamBase}${path}${url.search}`;
      const upstreamResp = await fetch(upstreamUrl, {
        method: request.method,
        headers: { "user-agent": request.headers.get("user-agent") || "CitizenFX/1" },
      });

      const headers = new Headers(upstreamResp.headers);

      const bootstrapOverride = env.BOOTSTRAP_VERSION_OVERRIDE ?? "0";
      if (bootstrapOverride !== "") {
        headers.set("x-amz-meta-bootstrap-version", bootstrapOverride);
      }

      const origManifestHeader = headers.get("x-amz-meta-branch-manifest");
      if (origManifestHeader && CUSTOM_OVERRIDES.length > 0) {
        const cleanOrig = origManifestHeader.replace(/,\s*$/, "").trim().toLowerCase();
        const patched = await buildPatchedManifest(upstreamBase, cleanOrig);
        if (patched) {
          headers.set("x-amz-meta-branch-manifest", patched.patchedHash);
          const cacheKey = new Request(
            `${url.origin}/${patched.patchedHash.slice(0, 2)}/${patched.patchedHash.slice(2, 4)}/${patched.patchedHash}`
          );
          const cacheResp = new Response(patched.patchedXml, {
            status: 200,
            headers: {
              "content-type": "application/octet-stream",
              "cache-control": "public, max-age=600",
            },
          });
          ctx.waitUntil(caches.default.put(cacheKey, cacheResp));
        }
      }

      return new Response(upstreamResp.body, {
        status: upstreamResp.status,
        statusText: upstreamResp.statusText,
        headers,
      });
    }

    // 2. Content-addressed object download: `/<h0:2>/<h2:2>/<hash>[.xz]`
    const objMatch = path.match(/^\/([0-9a-fA-F]{2})\/([0-9a-fA-F]{2})\/([0-9a-fA-F]{40,64})(\.xz)?$/);
    if (objMatch) {
      const hash = objMatch[3].toLowerCase();

      // 2a. Custom override file -> 302 redirect to custom host
      const customFile = CUSTOM_OVERRIDES.find(
        (f) => f.sha1.toLowerCase() === hash || f.sha256.toLowerCase() === hash
      );
      if (customFile) {
        return Response.redirect(customFile.url, 302);
      }

      // 2b. Check Cloudflare cache for our patched manifest
      const cached = await caches.default.match(new Request(`${url.origin}${path}`));
      if (cached) {
        return cached;
      }

      // 2c. Cache miss fallback for patched manifest (recompute from production head)
      if (CUSTOM_OVERRIDES.length > 0 && hash.length === 64 && !objMatch[4]) {
        const headResp = await fetch(`${upstreamBase}/heads/fivereborn/production`);
        const origManifest = (headResp.headers.get("x-amz-meta-branch-manifest") || "")
          .replace(/,\s*$/, "")
          .trim()
          .toLowerCase();
        if (origManifest) {
          const patched = await buildPatchedManifest(upstreamBase, origManifest);
          if (patched && patched.patchedHash === hash) {
            return new Response(patched.patchedXml, {
              status: 200,
              headers: {
                "content-type": "application/octet-stream",
                "cache-control": "public, max-age=600",
              },
            });
          }
        }
      }

      // 2d. Standard FiveM file -> 302 redirect to official FiveM CDN
      return Response.redirect(`${upstreamBase}${path}`, 302);
    }

    return Response.redirect(`${upstreamBase}${path}${url.search}`, 302);
  },
};
