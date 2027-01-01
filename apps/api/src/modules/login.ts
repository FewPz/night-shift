import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { generateCodeChallenge, validateAuthorizationCode } from "better-auth/oauth2";
import type { Database } from "../db/client";
import { userAccounts, userSessions, users, verifications } from "../db/schema";
import { bindGuest } from "./accounts";
import { wordsOf } from "./log";
import { GUEST_COOKIE, SESSION_LIFETIME_SECONDS } from "./sessions";

/** The companies with which somebody can log in, in the order of their buttons. */
export const PROVIDERS = ["google", "discord"] as const;
export type Provider = (typeof PROVIDERS)[number];

/** The pages that lead to a login, and where they come back to. */
export const LOGIN_PAGES = { home: "/", profile: "/profile" } as const;

export interface LoginSettings {
  secret: string;
  /** Where browsers find `/api/auth`. The companies send everybody back there. */
  origin: string;
  /** Only the companies that have keys. */
  providers: Partial<Record<Provider, { clientId: string; clientSecret: string }>>;
  /** Whether everybody comes through Caddy, which tells their address. Without it nobody is believed who says where they are. */
  isBehindProxy: boolean;
  /** Whether nobody can play as a guest. */
  isRequired: boolean;
}

/** Tells Better Auth whom it counts. */
const ADDRESS_HEADER = "x-night-shift-address";
const PATH = "/api/auth";
const PREFIX = "night-shift";
/** From one address, in a minute. A whole school can have the same one. */
const LOGINS_PER_MINUTE = { window: 60, max: 40 };

/**
 * Better Auth has a proof for every login that whoever brings back the code also began it. It hands that to Google, but not to
 * Discord, which takes it as well: https://docs.discord.com/developers/topics/oauth2
 */
const proofForDiscord = {
  id: "proof-for-discord",
  init: ({ socialProviders }) => ({
    context: {
      socialProviders: socialProviders.map((provider) => {
        if (provider.id !== "discord") return provider;
        return {
          ...provider,
          createAuthorizationURL: async (data) => {
            const url = await provider.createAuthorizationURL(data);
            url.searchParams.set("code_challenge", await generateCodeChallenge(data.codeVerifier));
            url.searchParams.set("code_challenge_method", "S256");
            return url;
          },
          validateAuthorizationCode: ({ code, codeVerifier, redirectURI }) =>
            validateAuthorizationCode({
              code,
              codeVerifier,
              redirectURI,
              options: provider.options!,
              tokenEndpoint: "https://discord.com/api/oauth2/token",
            }),
        };
      }),
    },
  }),
} satisfies BetterAuthPlugin;

/**
 * The login with accounts of other companies. Nothing else of Better Auth can be reached: a page only tells with which company, and
 * where all of it ends is written here.
 */
export function createLogin(db: Database, webOrigin: string, { secret, origin, providers, isBehindProxy, isRequired }: LoginSettings) {
  /**
   * An address would be there for anybody who gets to see the database. This is enough to notice that it is the same one at both
   * companies. Only for those that the company has checked: others could be anybody's.
   */
  const codeFor = (provider: Provider, id: string, email: string | null | undefined, isChecked: boolean | undefined) => {
    const isKnown = isChecked === true && !!email;
    const of = isKnown ? `email:${email.trim().toLowerCase()}` : `${provider}:${id}`;
    const code = new Bun.CryptoHasher("sha256", secret).update(of).digest("hex");
    return { name: "", image: undefined, email: `${code}@night-shift.invalid`, emailVerified: isKnown };
  };
  const { google, discord } = providers;

  const auth = betterAuth({
    appName: "Night Shift",
    baseURL: origin,
    basePath: PATH,
    secret,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: userSessions, account: userAccounts, verification: verifications },
      transaction: true,
    }),
    trustedOrigins: [webOrigin],
    socialProviders: {
      google: google && {
        ...google,
        // Without "profile", so neither the name nor the picture ever comes here.
        disableDefaultScope: true,
        scope: ["openid", "email"],
        includeGrantedScopes: false,
        prompt: "select_account",
        disableIdTokenSignIn: true,
        mapProfileToUser: (profile) => codeFor("google", profile.sub, profile.email, profile.email_verified),
      },
      discord: discord && {
        ...discord,
        disableIdTokenSignIn: true,
        mapProfileToUser: (profile) => codeFor("discord", profile.id, profile.email, profile.verified),
      },
    },
    plugins: [proofForDiscord],
    account: { updateAccountOnSignIn: false, storeStateStrategy: "database" },
    verification: { storeIdentifier: "hashed" },
    session: { expiresIn: SESSION_LIFETIME_SECONDS, updateAge: 24 * 60 * 60, cookieCache: { enabled: false } },
    databaseHooks: {
      account: {
        create: {
          before: async () => ({
            data: { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
          }),
        },
      },
      session: { create: { before: async () => ({ data: { ipAddress: null, userAgent: null } }) } },
    },
    hooks: {
      // The guest of this browser comes along. Who that is only its own cookie tells, and the login began in the same browser.
      after: createAuthMiddleware(async (ctx) => {
        const user = ctx.path === "/callback/:id" && ctx.context.newSession?.user;
        const guest = user && ctx.getCookie(GUEST_COOKIE);
        if (!guest) return;
        try {
          await bindGuest(db, user.id, guest);
        } catch (error) {
          // They are logged in, and the page offers them to join the guest later.
          console.error("[api] could not bind a guest to their account:", wordsOf(error));
        }
      }),
    },
    rateLimit: {
      enabled: true,
      storage: "memory",
      customRules: { "/sign-in/social": LOGINS_PER_MINUTE, "/callback/*": LOGINS_PER_MINUTE },
    },
    advanced: {
      cookiePrefix: PREFIX,
      useSecureCookies: origin.startsWith("https:"),
      ipAddress: { ipAddressHeaders: [ADDRESS_HEADER] },
      // Both are off by themselves in tests.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      database: { generateId: "uuid" },
    },
    // Otherwise it writes errors of the database into the log as they are, with all values.
    onAPIError: { errorURL: `${webOrigin}/?login=failed`, throw: true },
    telemetry: { enabled: false },
    logger: {
      level: "warn",
      log: (level, message, ...about) =>
        console[level === "error" ? "error" : "warn"]("[api] login:", ...[message, ...about].map(wordsOf).filter(Boolean)),
    },
  });

  async function ask(path: string, request: RequestInit): Promise<Response> {
    try {
      return await auth.handler(new Request(origin + PATH + path, request));
    } catch (error) {
      console.error("[api] login:", wordsOf(error));
      return new Response(null, { status: 500 });
    }
  }

  /** Nobody can send the address themselves, because it is set here in any case. */
  function headersFor(request: Request, socketAddress: string | undefined): Headers {
    const headers = new Headers();
    for (const name of ["cookie", "origin", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest"]) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    // Caddy writes the last one, whatever somebody has sent before it.
    const address = isBehindProxy ? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : socketAddress;
    if (address) headers.set(ADDRESS_HEADER, address);
    return headers;
  }

  return {
    providers: PROVIDERS.filter((provider) => providers[provider]),
    isRequired,

    /** Where the browser has to go to log in, and the cookie with which it has to come back. Ends at `path` of our page. */
    async begin(provider: Provider, path: string, request: Request, socketAddress?: string) {
      const back = webOrigin + path;
      const headers = headersFor(request, socketAddress);
      headers.set("content-type", "application/json");
      const answer = await ask("/sign-in/social", {
        method: "POST",
        headers,
        body: JSON.stringify({ provider, callbackURL: back, errorCallbackURL: `${back}?login=failed`, disableRedirect: true }),
      });
      if (answer.status === 429) return "too-often";
      const body: unknown = answer.ok ? await answer.json() : null;
      if (typeof body !== "object" || body === null || !("url" in body) || typeof body.url !== "string") return "login-failed";
      return { url: body.url, cookies: answer.headers.getSetCookie() };
    },

    /** Somebody comes back from the company. Ends at one of our pages in any case. */
    async finish(provider: Provider, request: Request, socketAddress?: string): Promise<Response> {
      const answer = await ask(`/callback/${provider}${new URL(request.url).search}`, { headers: headersFor(request, socketAddress) });
      const to = answer.headers.get("location");
      const isOurs = to !== null && new URL(to, origin).origin === webOrigin;
      const headers = new Headers({ location: isOurs ? to : `${webOrigin}/?login=failed`, "cache-control": "no-store" });
      for (const cookie of answer.headers.getSetCookie()) headers.append("set-cookie", cookie);
      return new Response(null, { status: 302, headers });
    },

    /** The account behind the cookies of a request, and those that it gets again so that it stays logged in. */
    async accountOf(cookie: string | undefined): Promise<{ userId: string; cookies: string[] } | null> {
      if (!cookie?.includes(`${PREFIX}.session_token=`)) return null;
      const { response, headers } = await auth.api.getSession({ headers: new Headers({ cookie }), returnHeaders: true });
      return response && { userId: response.user.id, cookies: headers.getSetCookie() };
    },

    /** Ends the session, also in the database, and returns the cookies that take it away from the browser. */
    async logOut(cookie: string): Promise<string[]> {
      const { headers } = await auth.api.signOut({ headers: new Headers({ cookie }), returnHeaders: true });
      return headers.getSetCookie();
    },
  };
}
export type Login = ReturnType<typeof createLogin>;
