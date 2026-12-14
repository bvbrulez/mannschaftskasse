// Baut vor den Tests eine Supabase-Variante gegen einen erfundenen Server (test.supabase.co),
// den tests/e2e/pages.spec.js im Browser nachbildet.
import { execFileSync } from "node:child_process";

export default function () {
  execFileSync(process.execPath, ["build.mjs", "--pages", "--out=dist-pages-test/index.html"], {
    env: { ...process.env, SUPABASE_URL: "https://test.supabase.co", SUPABASE_KEY: "test-key" },
    stdio: "inherit",
  });
}
