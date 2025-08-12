document.addEventListener('DOMContentLoaded', () => {
  const API = window.API_BASE || '';
  const $ = s => document.querySelector(s);

  const toast = (msg, ok=false) => {
    const el = $('#toast');
    el.textContent = msg;
    el.style.background = ok ? '#16a34a' : '#111827';
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2200);
  };

  // simple stores
  const token = {
    get: () => localStorage.getItem('token') || '',
    set: t => localStorage.setItem('token', t),
    clear: () => localStorage.removeItem('token')
  };
  const userStore = {
    get: () => JSON.parse(localStorage.getItem('user') || 'null'),
    set: u => localStorage.setItem('user', JSON.stringify(u)),
    clear: () => localStorage.removeItem('user')
  };

  // refs
  const authCard = $('#authCard'), loginForm = $('#loginForm'), registerForm = $('#registerForm');
  const btnShowLogin = $('#btnShowLogin'), btnShowRegister = $('#btnShowRegister'), btnLogout = $('#btnLogout');
  const btnCancelAuth = $('#btnCancelAuth'), btnCancelAuth2 = $('#btnCancelAuth2');
  const loginEmail = $('#loginEmail'), loginPassword = $('#loginPassword');
  const regName = $('#regName'), regEmail = $('#regEmail'), regPassword = $('#regPassword'), regPassword2 = $('#regPassword2');
  const uploader = $('#uploader'), caption = $('#caption'), fileInput = $('#file'), btnUpload = $('#btnUpload');
  const feedEl = $('#feed'), btnRefresh = $('#btnRefresh'), btnMore = $('#btnMore');

  let cursor = null;

  // helpers
  const esc = s => (s||'').replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
  const when = iso => iso ? `• ${new Date(iso).toLocaleString()}` : '';
  const makeIdem = () => (crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2)));

  function setAuthedUI(authed) {
    if (authed) {
      authCard.style.display = 'none';
      btnShowLogin.style.display = 'none';
      btnShowRegister.style.display = 'none';
      btnLogout.style.display = 'inline-block';
      uploader.style.display = 'block';
    } else {
      btnShowLogin.style.display = 'inline-block';
      btnShowRegister.style.display = 'inline-block';
      btnLogout.style.display = 'none';
      uploader.style.display = 'none';
    }
  }

  // show login/register modals
  btnShowLogin.onclick = () => { authCard.style.display='block'; loginForm.style.display='block'; registerForm.style.display='none'; };
  btnShowRegister.onclick = () => { authCard.style.display='block'; loginForm.style.display='none'; registerForm.style.display='block'; };
  btnCancelAuth.onclick = btnCancelAuth2.onclick = () => { authCard.style.display='none'; };

  btnLogout.onclick = () => { token.clear(); userStore.clear(); setAuthedUI(false); toast('Logged out'); };

  // auth
  $('#btnLogin').onclick = async () => {
    try{
      const r = await fetch(`${API}/api/auth/login`, {
        method:'POST', headers:{'content-type':'application/json'},
        body: JSON.stringify({ email: loginEmail.value.trim(), password: loginPassword.value })
      });
      const d = await r.json();
      if(!r.ok) throw new Error(d.error || 'Login failed');
      token.set(d.token); userStore.set(d.user);
      setAuthedUI(true); authCard.style.display='none';
      toast(`Hi ${d.user.name}!`, true);
      loadFeed(true);
    }catch(e){ toast(e.message); }
  };

  $('#btnRegister').onclick = async () => {
    try{
      if(regPassword.value !== regPassword2.value) throw new Error('Passwords do not match');
      const r = await fetch(`${API}/api/auth/register`, {
        method:'POST', headers:{'content-type':'application/json'},
        body: JSON.stringify({ name: regName.value.trim(), email: regEmail.value.trim(), password: regPassword.value })
      });
      const d = await r.json();
      if(!r.ok) throw new Error(d.error || 'Registration failed');
      toast('Account created. Please login.', true);
      loginForm.style.display='block'; registerForm.style.display='none';
    }catch(e){ toast(e.message); }
  };

  // upload + post
  btnUpload.onclick = async () => {
    const file = fileInput.files[0];
    if(!file) return toast('Pick a file first');
    btnUpload.disabled = true; const old = btnUpload.textContent; btnUpload.textContent = 'Uploading…';

    try{
      // 1) presign
      const r = await fetch(`${API}/api/s3/presign-upload`, {
        method:'POST',
        headers:{ 'authorization':`Bearer ${token.get()}`, 'content-type':'application/json' },
        body: JSON.stringify({ contentType:file.type, contentLength:file.size })
      });
      const ps = await r.json(); if(!r.ok) throw new Error(ps.error||'Presign failed');

      // 2) PUT to S3
      const put = await fetch(ps.url, {
        method:'PUT',
        headers:{ 'content-type': file.type, 'cache-control':'public, max-age=31536000, immutable' },
        body: file
      });
      if(!put.ok) throw new Error(`S3 upload failed (${put.status})`);

      // 3) create post (idempotent)
      const idem = makeIdem();
      const r2 = await fetch(`${API}/api/posts`, {
        method:'POST',
        headers:{ 'authorization':`Bearer ${token.get()}`, 'content-type':'application/json' },
        body: JSON.stringify({ key: ps.key, caption: caption.value.trim(), idempotencyKey: idem })
      });
      const d2 = await r2.json(); if(!r2.ok) throw new Error(d2.error||'Create failed');

      caption.value=''; fileInput.value='';
      loadFeed(true);
      toast(d2.duplicate ? 'Already posted (deduped)' : 'Posted!', true);
    }catch(e){ toast(e.message); }
    finally{ btnUpload.disabled=false; btnUpload.textContent = old; }
  };

  // feed (public)
  btnRefresh?.addEventListener('click', () => loadFeed(true));
  btnMore?.addEventListener('click', () => loadFeed(false));

  async function loadFeed(reset=false){
    if(reset){ cursor=null; feedEl.innerHTML=''; }
    const url = new URL(`${API}/api/posts`, window.location.origin);
    if(cursor) url.searchParams.set('cursor', cursor);
    const r = await fetch(url.toString());
    const d = await r.json();
    if(!r.ok){ console.error(d); return; }

    const me = userStore.get();

    (d.items||[]).forEach(p=>{
      const card = document.createElement('div'); card.className='post';
      const img = document.createElement('img'); img.src = p.imageUrl; img.alt = p.caption||'';
      const meta = document.createElement('div'); meta.className='meta';

      const top = document.createElement('div');
      top.style.display='flex'; top.style.justifyContent='space-between'; top.style.alignItems='center';

      const left = document.createElement('div');
      left.innerHTML = `<div>${esc(p.caption||'')}</div><div class="small">${esc(p.author||'')} ${when(p.createdAt)}</div>`;

      top.appendChild(left);

      if (me && p.authorId && me.id && p.authorId === me.id) {
        const btnDel = document.createElement('button');
        btnDel.className='btn danger'; btnDel.textContent='Delete';
        btnDel.onclick = async () => {
          btnDel.disabled = true;
          try{
            const rr = await fetch(`${API}/api/posts/${p.id}`, { method:'DELETE', headers:{ 'authorization':`Bearer ${token.get()}` }});
            if(!rr.ok){ const ee = await rr.json().catch(()=>({})); throw new Error(ee.error||'Delete failed'); }
            card.remove(); toast('Deleted', true);
          }catch(e){ toast(e.message); } finally{ btnDel.disabled=false; }
        };
        top.appendChild(btnDel);
      }

      meta.appendChild(top);
      card.appendChild(img); card.appendChild(meta);
      feedEl.appendChild(card);
    });

    cursor = d.nextCursor || null;
    btnMore.disabled = !cursor;
  }

  // init
  setAuthedUI(!!token.get());
  loadFeed(true);
});

