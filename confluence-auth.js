/* Neon authentication facade. Preserves the application session contract. */
(function () {
  'use strict';

  function providerName() {
    return 'neon';
  }

  function withProvider(url) {
    const target = new URL(url, location.origin);
    if (providerName() === 'neon') target.searchParams.set('backend', 'neon');
    return target.pathname + target.search + target.hash;
  }


  async function neonAuth() {
    if (window.CONFLUENCE_NEON_AUTH_CLIENT) return window.CONFLUENCE_NEON_AUTH_CLIENT;
    if (typeof window.bootstrapConfluenceNeon === 'function') await window.bootstrapConfluenceNeon();
    if (!window.CONFLUENCE_NEON_AUTH_CLIENT) throw new Error('Neon Auth client failed to bootstrap.');
    return window.CONFLUENCE_NEON_AUTH_CLIENT;
  }

  const auth = {
    withProvider,
    get provider() { return providerName(); },

    async getSessionResult() {
      return (await neonAuth()).getSession();
    },

    async getSession() {
      const result = await this.getSessionResult();
      if (result && result.error) throw result.error;
      if (!result || !result.data || !result.data.session) return null;
      return Object.assign({}, result.data.session, { user: result.data.user || null });
    },

    async getUser() {
      const result = await (await neonAuth()).getSession();
      if (result && result.error) throw result.error;
      return result && result.data ? result.data.user : null;
    },

    async requireSession() {
      const session = await this.getSession();
      if (!session) {
        const login = new URL('/login.html', location.origin);
        login.searchParams.set('next', location.pathname + location.search);
        location.href = withProvider(login.pathname + login.search);
        throw new Error('Authentication required');
      }
      return session;
    },

    async signInWithPassword(credentials) {
      const client = await neonAuth();
      const result = await client.signIn.email({
        email: credentials.email,
        password: credentials.password
      });
      if (result && result.error) return result;

      // Better Auth signIn.email() returns its own success payload rather than
      // the application's { data: { session } } shape. Resolve the authoritative
      // cookie-backed session and normalize it for the existing application.
      const sessionResult = await client.getSession();
      if (sessionResult && sessionResult.error) {
        return { data: { session: null, user: result && result.data ? result.data.user || null : null }, error: sessionResult.error };
      }
      const neonSession = sessionResult && sessionResult.data && sessionResult.data.session
        ? Object.assign({}, sessionResult.data.session, { user: sessionResult.data.user || null })
        : null;
      return {
        data: {
          session: neonSession,
          user: sessionResult && sessionResult.data ? sessionResult.data.user || null : null,
          providerData: result && result.data ? result.data : null
        },
        error: null
      };
    },

    async signUp(credentials) {
      const email = credentials.email;
      return (await neonAuth()).signUp.email({
        email,
        password: credentials.password,
        name: credentials.name || (email ? email.split('@')[0] : 'User')
      });
    },

    async requestPasswordReset(email, redirectTo) {
      const client = await neonAuth();
      if (!client.requestPasswordReset) throw new Error('Password reset is unavailable in the loaded Neon Auth client.');
      return client.requestPasswordReset({ email, redirectTo: new URL(redirectTo, location.origin).href });
    },

    async resetPassword(token, newPassword) {
      const client = await neonAuth();
      if (!client.resetPassword) throw new Error('Password reset is unavailable in the loaded Neon Auth client.');
      return client.resetPassword({ token, newPassword });
    },

    async signInWithOtp(options) {
      throw new Error('Magic-link sign-in is disabled. Use email and password.');
    },

    async signOut(options) {
      const client = await neonAuth();
      const result = await client.signOut();
      if (result && result.error) throw result.error;

      // Confirm the cookie-backed session is actually gone before redirecting.
      const after = await client.getSession();
      if (after && after.error) throw after.error;
      if (after && after.data && after.data.session) {
        throw new Error('Neon sign-out completed but the session is still active.');
      }
      return result;
    },

    async signOutAndRedirect() {
      await this.signOut();
      location.href = withProvider('/login.html');
    },

    async updateUser(attributes) {
      const supported = {};
      if (Object.prototype.hasOwnProperty.call(attributes || {}, 'name')) supported.name = attributes.name;
      if (Object.prototype.hasOwnProperty.call(attributes || {}, 'image')) supported.image = attributes.image;
      return (await neonAuth()).updateUser(supported);
    }
  };

  window.confluenceAuth = auth;
})();
