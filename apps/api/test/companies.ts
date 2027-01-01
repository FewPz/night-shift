import type { createTestApp } from "./setup";

/** Somebody at Google or Discord, as those would tell about them. */
export interface Person {
  id: string;
  email?: string | null;
  isChecked?: boolean;
}
type Browser = ReturnType<ReturnType<typeof createTestApp>["createBrowser"]>;

export const KEYS = {
  google: { clientId: "google-id", clientSecret: "google-secret" },
  discord: { clientId: "discord-id", clientSecret: "discord-secret" },
};
/** What they send besides, and what nobody may ever find here. */
export const PRIVATE = { name: "Somchai Private", picture: "private-picture", token: "private-token" };

/** Answers instead of Google and Discord, from now on until `close`. Nothing in these tests goes out to the internet. */
export function openCompanies() {
  const real = globalThis.fetch;
  /** Who has just agreed to log in, by the code that the browser takes back. */
  const agreed = new Map<string, { person: Person; challenge: string | null }>();
  const part = (content: object) => Buffer.from(JSON.stringify(content)).toString("base64url");

  const answer = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const { host, pathname } = new URL(request.url);
    if (host === "discord.com" && decodeURIComponent(pathname) === "/api/users/@me") {
      const code = request.headers.get("authorization")!.slice(`Bearer ${PRIVATE.token}-`.length);
      const { id, email = null, isChecked = true } = agreed.get(code)!.person;
      return Response.json({ id, username: PRIVATE.name, global_name: PRIVATE.name, discriminator: "0", avatar: PRIVATE.picture, email, verified: isChecked });
    }
    const keys = { "oauth2.googleapis.com/token": KEYS.google, "discord.com/api/oauth2/token": KEYS.discord }[host + pathname];
    if (!keys) throw new Error(`Nobody should ask ${request.url}`);
    const body = new URLSearchParams(await request.text());
    const code = body.get("code") ?? "";
    const { person, challenge } = agreed.get(code) ?? {};
    const isRight =
      person &&
      body.get("client_id") === keys.clientId &&
      body.get("client_secret") === keys.clientSecret &&
      (!challenge || new Bun.CryptoHasher("sha256").update(body.get("code_verifier") ?? "").digest("base64url") === challenge);
    if (!isRight) return Response.json({ error: "invalid_grant", error_description: "no such code" }, { status: 400 });
    return Response.json({
      access_token: `${PRIVATE.token}-${code}`,
      refresh_token: `${PRIVATE.token}-refresh`,
      token_type: "Bearer",
      expires_in: 3600,
      scope: "openid email",
      id_token: `${part({ alg: "RS256" })}.${part({ sub: person.id, email: person.email, email_verified: person.isChecked ?? true, name: PRIVATE.name, picture: PRIVATE.picture })}.${PRIVATE.token}`,
    });
  };
  globalThis.fetch = Object.assign(answer, { preconnect: real.preconnect });

  /** Presses the button, and agrees at the company. Returns where that sends the browser. */
  async function agree(browser: Browser, provider: keyof typeof KEYS, person: Person, page = "home") {
    const begun = await browser("POST", "/account/login", { provider, page });
    if (begun.status !== 200) throw new Error(`The login did not begin: ${begun.status}`);
    const url = new URL(begun.body.url);
    const code = crypto.randomUUID();
    agreed.set(code, { person, challenge: url.searchParams.get("code_challenge") });
    return { url, back: `/api/auth/callback/${provider}?${new URLSearchParams({ code, state: url.searchParams.get("state")! })}` };
  }

  return {
    agree,
    /** Logs in, and returns the page where that ends. */
    async logIn(browser: Browser, provider: keyof typeof KEYS, person: Person, page?: string) {
      const { back } = await agree(browser, provider, person, page);
      return (await browser("GET", back)).headers.get("location");
    },
    close: () => void (globalThis.fetch = real),
  };
}
