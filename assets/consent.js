// Tela de login e consentimento do OAuth 2.1 Server do Supabase (interno InsperAI).
// Fluxo: Supabase Auth manda o navegador para /consent?authorization_id=...
// 1. Sem sessão: botão "Entrar com Google" (PKCE), voltando para esta mesma URL.
// 2. Com sessão: getAuthorizationDetails -> mostra o app -> approve/deny -> redirect_url.

// Versão fixa. Os métodos supabase.auth.oauth.* existem desde a 2.78.0.
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
const SUPABASE_URL = 'https://nsxlbbgqugaliagdqzvt.supabase.co';
// Chave publicável: pública por definição, pode ficar no repositório.
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_hfAPkSNw-8erTcUSCyGqNQ_Z9I49PhE';

const $ = (id) => document.getElementById(id);
const VIEWS = ['view-loading', 'view-login', 'view-consent', 'view-redirect', 'view-error'];

function show(view) {
  for (const id of VIEWS) $(id).hidden = id !== view;
}

function setAlert(id, text) {
  const el = $(id);
  el.textContent = text || '';
  el.hidden = !text;
}

function showError(title, text, canRetry = false) {
  $('error-title').textContent = title;
  $('error-text').textContent = text;
  $('error-actions').hidden = !canRetry;
  show('view-error');
}

const MSG = {
  network: 'Não foi possível falar com o servidor. Confira a sua conexão e tente de novo.',
  expired: 'Este pedido de autorização expirou ou já foi usado. Volte para o Claude e conecte de novo.',
  generic: 'Não foi possível concluir. Volte para o Claude e conecte de novo.',
  loginFailed: 'Não foi possível entrar. Tente de novo.',
};

function isNetworkError(err) {
  if (!err) return false;
  if (err.name === 'AuthRetryableFetchError') return true;
  if (err instanceof TypeError) return true; // fetch falhou
  return err.status === 0;
}

function isExpiredError(err) {
  if (!err) return false;
  if (err.status === 404 || err.status === 410) return true;
  return /expir|not found|invalid|already|used/i.test(err.message || '');
}

function isSessionError(err) {
  if (!err) return false;
  return err.name === 'AuthSessionMissingError' || err.status === 401 ||
    err.code === 'session_not_found' || err.code === 'session_expired' || err.code === 'bad_jwt';
}

// URL desta página só com o authorization_id (usada como redirectTo do Google).
function consentUrl(authorizationId) {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('authorization_id', authorizationId);
  return url.toString();
}

// Lê e remove da URL erros devolvidos pelo login (?error=... ou #error=...).
function takeUrlError() {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const keys = ['error', 'error_code', 'error_description'];
  const found = keys.some((k) => url.searchParams.has(k) || hash.has(k));
  if (!found) return null;
  const description = url.searchParams.get('error_description') || hash.get('error_description') ||
    url.searchParams.get('error') || hash.get('error');
  for (const k of keys) url.searchParams.delete(k);
  url.hash = '';
  window.history.replaceState(window.history.state, '', url.toString());
  return description || 'erro desconhecido';
}

async function main() {
  const authorizationId = new URLSearchParams(window.location.search).get('authorization_id');

  if (!authorizationId) {
    showError(
      'Esta página é aberta pelo conector',
      'Ela não deve ser acessada direto. Para conectar, adicione o conector interno InsperAI no Claude e clique em conectar.'
    );
    return;
  }

  const urlError = takeUrlError();

  let createClient;
  try {
    ({ createClient } = await import(SUPABASE_JS));
  } catch {
    showError('Sem conexão', MSG.network, true);
    return;
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true, // troca o ?code= pela sessão e limpa a URL, mantendo authorization_id
      persistSession: true,
      autoRefreshToken: true,
      // insperai.github.io é compartilhado por outros sites da organização.
      storageKey: 'interno-insperai-login-auth',
    },
  });

  async function goLogin(message) {
    setAlert('login-error', message);
    $('btn-google').disabled = false;
    show('view-login');
  }

  $('btn-google').addEventListener('click', async () => {
    $('btn-google').disabled = true;
    setAlert('login-error', '');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: consentUrl(authorizationId),
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
      // O navegador é levado para o Google.
    } catch (err) {
      goLogin(isNetworkError(err) ? MSG.network : MSG.loginFailed);
    }
  });

  $('link-switch').addEventListener('click', async (event) => {
    event.preventDefault();
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Mesmo com erro, a sessão local é apagada.
    }
    goLogin('');
  });

  $('btn-retry').addEventListener('click', () => window.location.reload());

  async function decide(action) {
    const approve = $('btn-approve');
    const deny = $('btn-deny');
    approve.disabled = true;
    deny.disabled = true;
    setAlert('consent-error', '');
    (action === 'approve' ? approve : deny).textContent =
      action === 'approve' ? 'Permitindo...' : 'Recusando...';

    const reset = () => {
      approve.disabled = false;
      deny.disabled = false;
      approve.textContent = 'Permitir';
      deny.textContent = 'Recusar';
    };

    try {
      const fn = action === 'approve'
        ? supabase.auth.oauth.approveAuthorization
        : supabase.auth.oauth.denyAuthorization;
      const { data, error } = await fn(authorizationId, { skipBrowserRedirect: true });
      if (error) throw error;
      if (!data || !data.redirect_url) throw new Error('sem redirect_url');
      show('view-redirect');
      window.location.assign(data.redirect_url);
    } catch (err) {
      if (isNetworkError(err)) {
        reset();
        setAlert('consent-error', MSG.network);
      } else if (isSessionError(err)) {
        goLogin('A sua sessão expirou. Entre de novo.');
      } else if (isExpiredError(err)) {
        showError('Pedido expirado', MSG.expired);
      } else {
        showError('Algo deu errado', MSG.generic);
      }
    }
  }

  $('btn-approve').addEventListener('click', () => decide('approve'));
  $('btn-deny').addEventListener('click', () => decide('deny'));

  try {
    // Espera a inicialização (inclui a troca do ?code= depois do Google).
    const { error: initError } = await supabase.auth.initialize();
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      if (urlError || initError) {
        if (isNetworkError(initError)) {
          showError('Sem conexão', MSG.network, true);
          return;
        }
        // Remove um ?code= que não pôde ser usado.
        const url = new URL(window.location.href);
        if (url.searchParams.has('code')) {
          url.searchParams.delete('code');
          window.history.replaceState(window.history.state, '', url.toString());
        }
        goLogin(MSG.loginFailed);
        return;
      }
      goLogin('');
      return;
    }

    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) throw error;

    // Sem authorization_id: o usuário já autorizou antes, volta direto para o app.
    if (!('authorization_id' in data)) {
      show('view-redirect');
      window.location.replace(data.redirect_url);
      return;
    }

    $('client-name').textContent = (data.client && data.client.name) || 'O app';
    $('user-email').textContent = (data.user && data.user.email) || session.user.email || '';
    show('view-consent');
  } catch (err) {
    if (isNetworkError(err)) {
      showError('Sem conexão', MSG.network, true);
    } else if (isSessionError(err)) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      goLogin('A sua sessão expirou. Entre de novo.');
    } else if (isExpiredError(err)) {
      showError('Pedido expirado', MSG.expired);
    } else {
      showError('Algo deu errado', MSG.generic);
    }
  }
}

main();
