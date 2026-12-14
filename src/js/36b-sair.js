  // ---------- sair da conta (só no site próprio, onde há login) ----------
  (() => {
    const b = $('#btn-sair');
    if (!b || typeof window.ARCCORE_SAIR !== 'function') return; // no artifact não há login: o botão fica escondido
    b.hidden = false;
    b.onclick = async () => {
      const email = typeof window.ARCCORE_EMAIL === 'function' ? window.ARCCORE_EMAIL() : '';
      if (!confirm(email ? `Sair da conta ${email}?` : 'Sair da conta?')) return;
      b.disabled = true;
      try { await window.ARCCORE_SAIR(); } catch (e) { b.disabled = false; registrarErro('sair', e, true); }
    };
  })();
