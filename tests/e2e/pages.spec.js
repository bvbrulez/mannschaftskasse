// GitHub-Pages-Variante: Anmeldung und Supabase-Anbindung gegen einen nachgebildeten Server.
import { test as base, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { go, seed, TODAY } from "./fixtures.js";

const APP = "file://" + path.resolve(import.meta.dirname, "../../dist-pages-test/index.html");
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Bildet die Supabase-Schnittstellen nach, die die App benutzt (Auth, REST, RPC). */
async function fakeSupabase(page, { role, data = seed(), factors = [] }) {
  const rows = [];
  for (const [k, v] of Object.entries(data)) {
    if (k.includes("/")) { const [c, id] = k.split("/"); rows.push({ collection: c, id, data: v }); }
    else for (const [id, d] of Object.entries(v)) rows.push({ collection: k, id, data: d });
  }
  const log = { upserts: [], deletes: [], logins: [], factors, enrolled: 1 };
  const tokenEmail = req => JSON.parse(Buffer.from((req.headers()["authorization"] || "").split(".")[1] || "e30", "base64url")).email;
  const visible = r => role === "kassenwart" || (role === "prinz" && r.collection !== "private");
  const eq = (u, k) => u.searchParams.get(k)?.replace(/^eq\./, "");
  await page.route("https://test.supabase.co/**", async route => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password") {
      const b = req.postDataJSON(); log.logins.push(b.email);
      if (b.password !== "richtig") return json({ code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
      return json(JSON.parse(session(b.email, { factors })));
    }
    // Zweiter Faktor (TOTP); der richtige Code ist immer 123456
    if (u.pathname === "/auth/v1/user" && m === "GET") return json(JSON.parse(session(tokenEmail(req), { factors })).user);
    if (u.pathname === "/auth/v1/factors" && m === "POST") {
      const f = { id: "f" + ++log.enrolled, factor_type: "totp", friendly_name: req.postDataJSON().friendly_name, status: "unverified" };
      factors.push(f);
      return json({ id: f.id, type: "totp", totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200"/></svg>', secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", uri: "otpauth://totp/x" } });
    }
    const fm = u.pathname.match(/^\/auth\/v1\/factors\/([^/]+)(?:\/(challenge|verify))?$/);
    if (fm && m === "DELETE") { factors.splice(factors.findIndex(f => f.id === fm[1]), 1); return json({ id: fm[1] }); }
    if (fm?.[2] === "challenge") return json({ id: "c1", type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
    if (fm?.[2] === "verify") {
      if (req.postDataJSON().code !== "123456") return json({ code: "mfa_verification_failed", error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" }, 422);
      factors.find(f => f.id === fm[1]).status = "verified";
      return json(JSON.parse(session(tokenEmail(req), { aal: "aal2", factors })));
    }
    if (u.pathname === "/auth/v1/user" && m === "PUT") { log.password = req.postDataJSON().password; return json(JSON.parse(session("kasse@example.de")).user); }
    if (u.pathname === "/auth/v1/logout") return route.fulfill({ status: 204 });
    if (u.pathname === "/rest/v1/rpc/my_role") return json(role ?? null);
    if (u.pathname === "/rest/v1/docs") {
      const c = eq(u, "collection"), id = eq(u, "id");
      if (m === "GET") {
        let out = rows.filter(r => visible(r) && (!c || r.collection === c) && (!id || r.id === id));
        const off = Number(u.searchParams.get("offset") || 0), lim = Number(u.searchParams.get("limit") || 1000);
        out = out.slice(off, off + lim).map(r => ({ id: r.id, data: r.data }));
        return json(/vnd\.pgrst\.object/.test(req.headers()["accept"] || "") ? out[0] ?? null : out);
      }
      if (role !== "kassenwart") return json({ code: "42501", message: "new row violates row-level security policy" }, 403);
      if (m === "POST") {
        for (const b of [].concat(req.postDataJSON())) {
          const i = rows.findIndex(r => r.collection === b.collection && r.id === b.id);
          if (i >= 0) rows[i] = b; else rows.push(b);
          log.upserts.push(b);
        }
        return route.fulfill({ status: 201, body: "" });
      }
      if (m === "DELETE") {
        const gone = rows.filter(r => r.collection === c && r.id === id);
        for (const g of gone) rows.splice(rows.indexOf(g), 1);
        log.deletes.push(c + "/" + id);
        return json(gone.map(g => ({ id: g.id })));
      }
    }
    return route.fulfill({ status: 404, body: "" });
  });
  return log;
}

/** Angemeldete Sitzung so in den Browser legen, wie supabase-js sie speichert. aal2 = mit Code angemeldet. */
const session = (email, { aal = "aal1", factors = [] } = {}) => {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24 * 365 * 5;
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", email, exp, role: "authenticated", aud: "authenticated", aal })}.sig`;
  return JSON.stringify({ access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp,
    user: { id: "u1", email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, factors: structuredClone(factors) } });
};
const VERIFIED = () => [{ id: "f1", factor_type: "totp", friendly_name: "Prinzen-Kasse", status: "verified" }];

const test = base.extend({
  start: async ({ page }, use) => {
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    // Kassenwart startet, wenn nicht anders angegeben, mit eingerichtetem Code und aal2-Anmeldung
    await use(async ({ email, role, view = "uebersicht", aal = role === "kassenwart" ? "aal2" : "aal1", factors = role === "kassenwart" ? VERIFIED() : [] } = {}) => {
      await page.clock.setFixedTime(new Date(TODAY));
      const log = await fakeSupabase(page, { role, factors });
      await page.addInitScript(([s, v]) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); if (s) localStorage.setItem("sb-test-auth-token", s); } localStorage.setItem("kasse.view", v); }, [email ? session(email, { aal, factors }) : null, view]);
      await page.goto(APP);
      return log;
    });
    expect(errors, "JavaScript-Fehler auf der Seite").toEqual([]);
  },
});

test("Anmelden mit E-Mail und Passwort", async ({ page, start }) => {
  const log = await start({ role: "prinz" });
  await expect(page.locator("#role")).toHaveText("Nicht angemeldet");
  await expect(page.locator("#toptabs button")).toHaveCount(0);
  await page.locator("#loginEmail").fill("Reader@uhc-prinzen.de");
  await page.locator("#loginPassword").fill("falsch");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.locator(".card.auth .err")).toHaveText("E-Mail-Adresse oder Passwort stimmt nicht.");
  await page.locator("#loginPassword").fill("richtig");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.locator("#role")).toHaveText("Prinz · nur lesen");
  await expect(page.locator("#account")).toContainText("Angemeldet als reader@uhc-prinzen.de");
  expect(log.logins).toEqual(["reader@uhc-prinzen.de", "reader@uhc-prinzen.de"]);
});

test("Angemeldet, aber ohne Rolle", async ({ page, start }) => {
  await start({ email: "fremd@example.de", role: null });
  await expect(page.getByRole("heading", { name: "Noch nicht freigeschaltet" })).toBeVisible();
  await expect(page.locator("#account")).toContainText("Angemeldet als fremd@example.de");
});

test("Kassenwart: Daten aus Supabase, Buchung speichern und löschen", async ({ page, start }) => {
  const log = await start({ email: "kasse@example.de", role: "kassenwart", view: "buchungen" });
  await expect(page.locator("#role")).toHaveText("Kassenwart");
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" })).toBeVisible();
  await page.locator("#view .item", { hasText: "Platzmiete Februar" }).click();
  await page.locator("#txAmount").fill("125,00");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" })).toContainText("−125,00 €");
  expect(log.upserts.at(-1)).toMatchObject({ collection: "tx", id: "t2", data: { amount: 12500, payee: "UHC" } });
  await page.locator("#view .item", { hasText: "Platzmiete Februar" }).click();
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.locator("#view .item", { hasText: "Platzmiete Februar" })).toHaveCount(0);
  expect(log.deletes).toEqual(["tx/t2"]);
  // Geburtsdatum und Telefon aus der Sammlung "private"
  await go(page, "Mitglieder");
  await expect(page.locator("#view .item", { hasText: "Muster, Anton" }).first()).toContainText("0171 2345678");  // Eigenes Passwort ändern
  await go(page, "Einstellungen");
  await page.locator("#newPw").fill("neues-passwort");
  await page.locator("#newPw2").fill("anderes");
  await page.getByRole("button", { name: "Passwort ändern" }).click();
  await expect(page.locator(".card .err", { hasText: "stimmen nicht überein" })).toBeVisible();
  await page.locator("#newPw2").fill("neues-passwort");
  await page.getByRole("button", { name: "Passwort ändern" }).click();
  await expect(page.locator("#toast")).toContainText("Passwort geändert");
  expect(log.password).toBe("neues-passwort");
});

test("Prinz: liest, sieht keine privaten Daten, kann nichts ändern", async ({ page, start }) => {
  await start({ email: "prinz@example.de", role: "prinz", view: "mitglieder" });
  await expect(page.locator("#role")).toHaveText("Prinz · nur lesen");
  await expect(page.locator("#view .item", { hasText: "Muster, Anton" }).first()).toContainText("Geburtstag 20.05.");
  await expect(page.locator("#view")).not.toContainText("0171");
  await expect(page.locator("#fab")).toBeHidden();
});

test("Einstellungen speichern: Meldung ohne Zusatztext", async ({ page, start }) => {
  await start({ email: "kasse@example.de", role: "kassenwart", view: "einstellungen" });
  await page.locator("#setTeam").fill("Wesselbleker Prinzen");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.locator("#toast")).toHaveText("Einstellungen gespeichert");
});

test("UHC-Wappen im Kopf und als Favicon", async ({ page, start }) => {
  await start();
  const logo = page.locator(".crest.logo img");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate(img => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('link[rel="icon"][href="favicon.png"]')).toHaveCount(1);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "apple-touch-icon.png");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "manifest.webmanifest");
  await expect(page.locator(".bottomnav")).toBeHidden();
});

test("Als App installierbar: Manifest, Symbole, Hinweis fürs iPhone", async ({ page, start }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" }));
  await start();
  await expect(page.locator("#install")).toContainText("Zum Home-Bildschirm");
  // file:// erlaubt kein fetch, darum das Manifest direkt aus dem Build lesen
  const m = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../dist-pages-test/manifest.webmanifest"), "utf8"));
  expect(m).toMatchObject({ display: "standalone", start_url: "./", short_name: "Prinzen-Kasse" });
  for (const i of m.icons) {
    const ok = await page.evaluate(async src => { const img = new Image(); img.src = src; await img.decode(); return img.naturalWidth; }, i.src);
    expect(ok, i.src).toBe(Number(i.sizes.split("x")[0]));
  }
});

test("Kassenwart: nach dem Passwort den Code aus der App", async ({ page, start }) => {
  await start({ email: "kasse@example.de", role: "kassenwart", aal: "aal1" });
  await expect(page.getByRole("heading", { name: "Code eingeben" })).toBeVisible();
  await expect(page.locator("#toptabs button")).toHaveCount(0);
  await page.locator("#mfaCode").fill("000000");
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.locator(".card.auth .err")).toContainText("Der Code stimmt nicht");
  await page.locator("#mfaCode").fill("123456");
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.locator("#role")).toHaveText("Kassenwart");
});

test("Kassenwart ohne Code: Einrichtung per QR-Code, abgebrochene Versuche werden aufgeräumt", async ({ page, start }) => {
  const log = await start({ email: "kasse@example.de", role: "kassenwart", aal: "aal1", factors: [{ id: "alt", factor_type: "totp", status: "unverified" }] });
  await expect(page.getByRole("heading", { name: "Anmeldung mit Code einrichten" })).toBeVisible();
  await page.getByRole("button", { name: "Einrichten" }).click();
  await expect(page.getByRole("heading", { name: "Code scannen" })).toBeVisible();
  await expect(page.getByAltText("QR-Code für die Authenticator-App")).toBeVisible();
  await expect(page.locator("#mfaOpenApp")).toHaveAttribute("href", "otpauth://totp/x");
  await expect(page.locator("#mfaSecret")).toHaveText("JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP");
  expect(log.factors.map(f => f.id)).toEqual(["f2"]);
  await page.locator("#mfaCode").fill("123456");
  await page.getByRole("button", { name: "Einrichtung abschließen" }).click();
  await expect(page.locator("#role")).toHaveText("Kassenwart");
  expect(log.factors).toMatchObject([{ id: "f2", status: "verified", friendly_name: "Prinzen-Kasse" }]);
  await go(page, "Einstellungen");
  await expect(page.locator("#view")).toContainText("mit einem Code aus der Authenticator-App geschützt");
});

test("Prinz braucht keinen Code", async ({ page, start }) => {
  await start({ email: "reader@uhc-prinzen.de", role: "prinz" });
  await expect(page.locator("#role")).toHaveText("Prinz · nur lesen");
});
