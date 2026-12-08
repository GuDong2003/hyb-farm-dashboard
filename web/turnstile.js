(function (root) {
  'use strict';

  const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  let scriptRequest;

  function loadApi() {
    if (root.turnstile) return Promise.resolve(root.turnstile);
    if (scriptRequest) return scriptRequest;
    scriptRequest = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        root.clearTimeout(timer);
        script.remove();
        scriptRequest = null;
        reject(new Error('安全验证暂时不可用，请重试。'));
      };
      const timer = root.setTimeout(fail, 8000);
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        if (!root.turnstile) return fail();
        root.clearTimeout(timer);
        resolve(root.turnstile);
      };
      script.onerror = fail;
      document.head.appendChild(script);
    });
    return scriptRequest;
  }

  function run(host, siteKey, action, signal) {
    const message = host.querySelector('[data-verification-message]');
    const container = host.querySelector('[data-verification-widget]');
    return new Promise((resolve, reject) => {
      let api;
      let widget;
      let settled = false;
      const finish = (error, token) => {
        if (settled) return;
        settled = true;
        root.clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        if (widget != null) {
          try { api.remove(widget); } catch (_) {}
        }
        host.hidden = true;
        if (error) reject(error);
        else resolve(token);
      };
      const cancel = () => finish(new DOMException('已取消验证', 'AbortError'));
      const fail = () => finish(new Error('安全验证未完成，请重试。'));
      const timer = root.setTimeout(fail, 120_000);
      if (signal.aborted) return cancel();
      signal.addEventListener('abort', cancel, { once: true });
      message.textContent = '正在验证…';
      host.hidden = false;
      loadApi().then((provider) => {
        if (settled) return;
        api = provider;
        widget = api.render(container, {
          sitekey: siteKey,
          action,
          execution: 'execute',
          appearance: 'interaction-only',
          language: 'zh-CN',
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          size: container.clientWidth < 300 ? 'compact' : 'flexible',
          retry: 'never',
          'refresh-expired': 'manual',
          'refresh-timeout': 'manual',
          callback: (token) => finish(null, token),
          'before-interactive-callback': () => {
            message.textContent = host.dataset.verificationPrompt || '完成安全验证后继续。';
          },
          'error-callback': fail,
          'expired-callback': fail,
          'timeout-callback': fail,
          'unsupported-callback': fail
        });
        api.execute(container);
      }).catch(error => finish(error));
    });
  }

  root.HYBTurnstile = { run };
})(window);
