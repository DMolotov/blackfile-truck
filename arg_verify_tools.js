// ARG helper snippets for blackfile-index desktop context.
// Usage: paste this file content into browser DevTools Console.
// This script does NOT patch _w95_check and does NOT fake success.

(function setupArgHelpers() {
  const API = "/api/verify";
  const RECYCLE_FILES = [
    "~WRL001.tmp",
    "sys_log_x86.dmp",
    "0x892A.bin",
    "user_profile.dat",
    "mem_dump.sys",
  ];

  function toPreview(value) {
    if (typeof value === "string") return value.slice(0, 220);
    return value;
  }

  async function readBody(response) {
    const text = await response.text();
    try {
      return { json: JSON.parse(text), raw: text };
    } catch {
      return { json: null, raw: text };
    }
  }

  async function verifyRequest(code, context = "desktop") {
    const response = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, context }),
    });
    const body = await readBody(response);
    return {
      ok: response.ok,
      status: response.status,
      code,
      context,
      body: body.json ?? body.raw,
    };
  }

  function installVerifyLogger() {
    if (window.__argVerifyFetchHookInstalled) return;
    window.__argVerifyFetchHookInstalled = true;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const [url, opts] = args;
      const isVerify = String(url).includes(API);
      if (isVerify) {
        console.log("[verify request]", opts?.body ?? null);
      }
      const res = await originalFetch(...args);
      if (isVerify) {
        const clone = res.clone();
        const text = await clone.text();
        console.log("[verify response]", res.status, toPreview(text));
      }
      return res;
    };
  }

  async function probeContexts(code, contexts = ["desktop", "docs", "recycle"]) {
    const rows = [];
    for (const context of contexts) {
      let row;
      try {
        const result = await verifyRequest(code, context);
        const body = result.body;
        row = {
          context,
          code,
          status: result.status,
          success: Boolean(body && typeof body === "object" && body.success),
          asset:
            body && typeof body === "object" && typeof body.asset === "string"
              ? body.asset
              : "",
          preview: toPreview(body),
        };
      } catch (error) {
        row = {
          context,
          code,
          status: "ERR",
          success: false,
          asset: "",
          preview: String(error),
        };
      }
      rows.push(row);
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    console.table(rows);
    return rows;
  }

  async function probeRecycleApi(password = "THE_TRUTH") {
    const codes = Array.from(
      new Set([password, "CITF_MEMO.TIF", "CITF_MEMO", "convo", ...RECYCLE_FILES]),
    );
    const out = [];
    for (const code of codes) {
      const rows = await probeContexts(code);
      out.push(...rows);
    }
    const hits = out.filter((r) => r.success && r.asset);
    if (hits.length) {
      console.log("Asset hits:");
      console.table(hits);
    } else {
      console.log("No success+asset hits in tested recycle/doc/desktop combinations.");
    }
    return { hits, rows: out };
  }

  async function tryOpenRecycleFile(fileName, password = "THE_TRUTH") {
    const candidates = [fileName, password];
    for (const code of candidates) {
      const rows = await probeContexts(code, ["recycle", "desktop", "docs"]);
      for (const row of rows) {
        if (row.success && row.asset) {
          if (typeof window._w95_showImg === "function") {
            window._w95_showImg(row.asset);
          } else {
            window.open(row.asset, "_blank");
          }
          return row;
        }
      }
    }
    return null;
  }

  // Quick helper to test direct asset paths in Imaging.
  function openAsset(path) {
    if (typeof window._w95_showImg === "function") {
      window._w95_showImg(path);
    } else {
      window.open(path, "_blank");
    }
  }

  Object.assign(window, {
    RECYCLE_FILES,
    installVerifyLogger,
    verifyRequest,
    verifyCode: (code) => verifyRequest(code, "desktop"),
    probeContexts,
    probeRecycleApi,
    tryOpenRecycleFile,
    openAsset,
  });
})();
