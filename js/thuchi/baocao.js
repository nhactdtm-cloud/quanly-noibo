// baocao.js - BÁO CÁO THU CHI: khung sổ của crm.css + phần CSS riêng nằm trong thuchi.css
// Nạp SAU thuchi.js và crm.js
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const FB = String(FirebaseConfig.URL).replace(/\/$/, '');
  const KEY = FirebaseConfig.KEY || '';
  const PAGE = 300;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const money = n => Number(n || 0).toLocaleString('vi-VN') + '\u00a0₫';
  const when = t => String(t || '').replace(/\b\d\b(?=[\/:])|\b\d\b(?= )/g, '0$&');   // 2/1/2027 -> 02/01/2027
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
  const me = () => (localStorage.getItem('loggedUser') || '').trim().toUpperCase();
  const master = () => (localStorage.getItem('loggedRole') || '').trim().toUpperCase() === 'MASTER';
  const admin = i => (i.adminName || '').trim().toUpperCase();
  const note = (m, t) => typeof NotiModule !== 'undefined' ? NotiModule.show(m, t) : alert(m);
  // 'thu' | 'chi' | '' (bỏ qua)
  const flow = i => {
    const m = String(i.mode || '').trim().toUpperCase();
    if (m === 'THU' || m === 'THU TIỀN') return i.hoaDon ? 'thu' : '';
    return m === 'CHI' || m === 'CHI TIỀN' ? 'chi' : '';
  };

  const RANGES = [['all', 'Tất cả'], ['today', 'Hôm nay'], ['yes', 'Hôm qua'], ['7', '7 ngày qua'],
                  ['30', '30 ngày qua'], ['month', 'Tháng này'], ['custom', 'Chọn khoảng ngày...']];
  const FLOWS = [['', 'Tất cả'], ['thu', 'Thu tiền'], ['chi', 'Chi tiền']];
  let root, data = [], state = 'loading', shown = PAGE, moLoai = false;
  const f = { q: '', range: 'all', from: '', to: '', flow: '', type: '', user: '' };

  // ---------- Giao diện: nhân bản CSS của CRM ----------
  let cssDone = false;
  function cloneCSS() {
    if (cssDone) return;
    const swap = t => t.replace(/#crm-/g, '#bc-').replace(/#btn-g\b/g, '#btn-t');
    const walk = rules => Array.from(rules).map(r => {
      if (r.selectorText !== undefined) return /#crm-/.test(r.selectorText) ? swap(r.cssText) : '';
      if (r.media && r.cssRules) { const in_ = walk(r.cssRules); return in_ ? `@media ${r.media.mediaText}{${in_}}` : ''; }
      return '';
    }).join('');
    let css = '';
    Array.from(document.styleSheets).forEach(s => {
      try { css += walk(s.cssRules); if (/crm\.css/.test(s.href || '')) cssDone = true; } catch (e) { /* khác tên miền */ }
    });
    // Bố cục phần lọc và tổng kết
    css += 'html body #bc-root .crm-bar{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;align-items:end}';
    css += 'html body #bc-root .crm-bar>div{min-width:0;margin:0}';
    css += 'html body #bc-root .crm-bar input,#bc-root .crm-bar select{width:100%;height:36px;box-sizing:border-box}';
    css += 'html body #bc-root .bc-sum{display:grid;grid-template-columns:repeat(3,1fr);margin-top:24px;border:1px solid var(--line)}';
    css += 'html body #bc-root .bc-sum>div{display:grid;gap:4px;padding:14px 18px}';
    css += 'html body #bc-root .bc-sum>div+div{border-left:1px solid var(--line)}';
    css += 'html body #bc-root .bc-sum span,#bc-root .bc-count{font-size:13px;color:var(--mute)}';
    css += 'html body #bc-root .bc-sum b{font-size:24px;font-weight:600}';
    css += 'html body #bc-root .bc-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 48px;margin:16px 0 24px}';
    css += 'html body #bc-root .bc-groups h3{margin:0 0 4px;font-size:13px;font-weight:600}';
    css += 'html body #bc-root .bc-groups section>div{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px}';
    css += 'html body #bc-root .bc-count{margin-bottom:8px}';
    css += 'html body #bc-root b.bc-thu{color:var(--accent)}';
    css += 'html body #bc-root b.bc-chi{color:#b42318}';
    css += '@media(max-width:600px){html body #bc-root .bc-sum{grid-template-columns:1fr}html body #bc-root .bc-sum>div{display:flex;justify-content:space-between;align-items:center}html body #bc-root .bc-sum>div+div{border-left:0;border-top:1px solid var(--line)}html body #bc-root .bc-sum b{font-size:18px}}';
    let st = $('bc-css');
    if (!st) { st = document.createElement('style'); st.id = 'bc-css'; document.head.appendChild(st); }
    st.textContent = css;
  }

  // ---------- Dữ liệu ----------
  async function load() {
    state = 'loading'; renderList();
    try {
      const r = await fetch(`${FB}/thuchi.json${KEY ? '?auth=' + KEY : ''}`);
      if (!r.ok) throw new Error(r.status);
      const all = Object.values((await r.json()) || {});
      const key = i => {
        const [h = '00', m = '00'] = (String(i.thoiGian || '').split(' ')[1] || '').split(':');
        return (i.ngayGiaoDich || '') + h.padStart(2, '0') + m.padStart(2, '0');
      };
      data = all.filter(i => i && flow(i) && (master() || admin(i) === me()))
                .sort((a, b) => key(b).localeCompare(key(a)));
      state = 'ok';
    } catch (e) { console.error('Báo cáo:', e); state = 'error'; }
    render();
  }

  function rows() {
    let from = '', to = '';
    if (f.range === 'today') from = to = ago(0);
    else if (f.range === 'yes') from = to = ago(1);
    else if (f.range === '7') { from = ago(6); to = ago(0); }
    else if (f.range === '30') { from = ago(29); to = ago(0); }
    else if (f.range === 'month') { from = ago(0).slice(0, 8) + '01'; to = ago(0); }
    else if (f.range === 'custom') { from = f.from; to = f.to; }
    const q = slug(f.q);
    return data.filter(i => {
      const d = i.ngayGiaoDich || '';
      return (!from || d >= from) && (!to || (d && d <= to))
        && (!f.flow || flow(i) === f.flow) && (!f.type || i.loaiGd === f.type) && (!f.user || admin(i) === f.user)
        && (!q || slug([i.hoaDon, i.khachHang, i.phone, i.ghiChu].join(' ')).includes(q));
    });
  }

  // ---------- Hiển thị ----------
  const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const uniq = (list, fn) => [...new Set(list.map(fn).filter(Boolean))].sort().map(v => [v, v]);
  const field = (label, html) => `<div><label>${label}</label>${html}</div>`;

  function render() {
    const typed = data.filter(i => !f.flow || flow(i) === f.flow);
    root.querySelector('.crm-wrap').innerHTML = `
      <div class="crm-head"><h2>BÁO CÁO THU CHI</h2><button type="button" class="crm-go" data-csv>Tải file Excel (CSV)</button></div>
      <div class="crm-card">
        <div class="crm-bar">
          ${field('TÌM GIAO DỊCH', `<input id="bc-cq" value="${esc(f.q)}" placeholder="Tên, SĐT, mã, ghi chú..." autocomplete="off">`)}
          ${field('THỜI GIAN', `<select data-f="range">${opts(RANGES, f.range)}</select>`)}
          ${f.range === 'custom' ? field('TỪ NGÀY', `<input type="date" data-f="from" value="${f.from}">`) + field('ĐẾN NGÀY', `<input type="date" data-f="to" value="${f.to}">`) : ''}
          ${field('THU / CHI', `<select data-f="flow">${opts(FLOWS, f.flow)}</select>`)}
          ${field('LOẠI GIAO DỊCH', `<select data-f="type">${opts([['', 'Tất cả'], ...uniq(typed, i => i.loaiGd)], f.type)}</select>`)}
          ${master() ? field('TÀI KHOẢN', `<select data-f="user">${opts([['', 'Tất cả'], ...uniq(data, admin)], f.user)}</select>`) : ''}
        </div>
        <div id="bc-list"></div>
      </div>`;
    renderList();
  }

  function renderList() {
    const box = $('bc-list'); if (!box) return;
    if (state !== 'ok') { box.innerHTML = `<div class="crm-empty">${state === 'loading' ? 'Đang tải dữ liệu...' : 'Không tải được dữ liệu. Đóng rồi mở lại để thử lại.'}</div>`; return; }
    const list = rows(), byType = {}, sum = { thu: 0, chi: 0 };
    list.forEach(i => {
      const k = flow(i), n = Number(i.soTien || 0), t = k + '|' + (i.loaiGd || 'KHÁC');
      sum[k] += n; byType[t] = (byType[t] || 0) + n;
    });
    const body = list.slice(0, shown).map((i, n) => `
      <tr ${i.hoaDon ? `data-hd="${esc(i.hoaDon)}"` : ''}>
        <td class="c t-stt">${n + 1}</td>
        <td class="t-gid" data-label="Mã HĐ" ${i.hoaDon ? `data-copy="${esc(i.hoaDon)}" title="Bấm để sao chép"` : ''}>${esc(i.hoaDon || '-')}</td>
        <td class="t-name" data-stt="${n + 1}"><b>${esc(i.khachHang)}</b>${i.phone ? `<div class="sub">${esc(i.phone)}</div>` : ''}</td>
        <td class="t-goi" data-label="Loại">${esc(i.loaiGd)}</td>
        <td data-label="Ghi chú">${esc(i.ghiChu)}</td>
        <td class="t-end t-money" data-label="Số tiền"><b class="bc-${flow(i)}">${flow(i) === 'chi' ? '−' : '+'}${money(i.soTien)}</b></td>
        <td class="c" data-label="Thời gian">${esc(when(i.thoiGian))}</td>
        <td class="c" data-label="Người nhập">${esc(i.adminName)}</td>
      </tr>`).join('');
    const group = (k, ten) => {
      const items = Object.entries(byType).filter(([t]) => t.startsWith(k + '|')).sort((a, b) => b[1] - a[1]);
      return items.length ? `<section><h3>${ten}</h3>${items.map(([t, v]) => `<div><span>${esc(t.slice(k.length + 1))}</span><b>${money(v)}</b></div>`).join('')}</section>` : '';
    };
    const cellSum = (label, v, cls) => `<div><span>${label}</span><b class="${cls}">${money(v)}</b></div>`;
    box.innerHTML = `
      <div class="bc-sum">${cellSum('Tổng thu', sum.thu, 'bc-thu')}${cellSum('Tổng chi', sum.chi, 'bc-chi')}${cellSum('Còn lại', sum.thu - sum.chi, '')}</div>
      <details class="bc-more" ${moLoai ? 'open' : ''}>
        <summary>Chi tiết theo loại</summary>
        <div class="bc-groups">${group('thu', 'Thu theo loại')}${group('chi', 'Chi theo loại')}</div>
      </details>
      <div class="bc-count">${list.length} giao dịch</div>
      <div class="crm-tblwrap"><table class="crm-tbl">
        <thead><tr>${['STT', 'MÃ HÓA ĐƠN', 'KHÁCH HÀNG', 'LOẠI GIAO DỊCH', 'GHI CHÚ', 'SỐ TIỀN', 'THỜI GIAN', 'NGƯỜI NHẬP'].map(t => `<th>${t}</th>`).join('')}</tr></thead>
        <tbody>${body || '<tr><td colspan="8" class="crm-empty">Không có giao dịch khớp bộ lọc này.</td></tr>'}</tbody>
      </table></div>
      ${list.length > shown ? `<div class="crm-empty">Đang hiện ${shown}/${list.length}. <button type="button" class="crm-go" data-more>Xem thêm</button></div>` : ''}`;
  }

  // Xuất đúng các dòng đang lọc
  function exportCSV() {
    const list = rows(); if (state !== 'ok' || !list.length) return note('Không có dữ liệu để tải!', 'error');
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && s !== '-') s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const lines = [['Thu/Chi', 'Mã hóa đơn', 'Khách hàng', 'SĐT', 'Loại', 'Ghi chú', 'Số tiền', 'Thời gian', 'Người nhập'],
      ...list.map(i => [flow(i) === 'chi' ? 'Chi' : 'Thu', i.hoaDon, i.khachHang, i.phone ? '\t' + i.phone : '', i.loaiGd, i.ghiChu, Number(i.soTien || 0), i.thoiGian, i.adminName])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `thu-chi-${ago(0)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Sổ + nút menu ----------
  function buildRoot() {
    root = document.createElement('div'); root.id = 'bc-root';
    const close = typeof UIButton !== 'undefined' && UIButton.closeModal ? UIButton.closeModal('bc-close') : '<span id="bc-close" class="ui-close-btn">&times;</span>';
    root.innerHTML = `<div class="crm-book"><div class="crm-wrap"></div><div class="crm-cover"><b>THU CHI</b><small>BÁO CÁO THU CHI</small></div>${close}</div>`;
    document.body.appendChild(root);
    const hide = () => root.classList.remove('open');
    $('bc-close')?.addEventListener('click', hide);
    root.addEventListener('click', e => {
      if (e.target === root) return hide();
      if (e.target.closest('[data-csv]')) return exportCSV();
      if (e.target.closest('[data-more]')) { shown += PAGE; return renderList(); }
      const cp = e.target.closest('[data-copy]');
      if (cp) return ThuChiModule.saoChepMa(cp.dataset.copy);
      const tr = e.target.closest('[data-hd]');
      if (tr) {                              // giữ sổ mở, popup hóa đơn nằm đè lên trên
        moChiTietHoaDon(tr.dataset.hd);
        document.getElementById('detailModal')?.style.setProperty('z-index', '100000', 'important');
      }
    });

    // Nhớ đang mở hay đóng, để lọc / tìm kiếm không làm nó tự thu lại
    root.addEventListener('toggle', e => {
      if (e.target.classList.contains('bc-more') && e.target.isConnected) moLoai = e.target.open;
    }, true);
    root.addEventListener('click', e => {
      if (e.target.closest('.bc-more > summary')) moLoai = !e.target.closest('.bc-more').open;
    });
    
    root.addEventListener('input', e => { if (e.target.id === 'bc-cq') { f.q = e.target.value; shown = PAGE; renderList(); } });
    root.addEventListener('change', e => {
      const k = e.target.dataset.f; if (!k) return;
      f[k] = e.target.value; shown = PAGE;
      if (k === 'flow') f.type = '';
      k === 'range' || k === 'flow' ? render() : renderList();
    });
  }

  function init() {
    const tab = $('btn-t'); if (!tab) return console.warn('baocao.js: không thấy nút #btn-t');
    buildRoot(); cloneCSS();

    // Bấm SỬA thì mới đóng sổ (để thấy form THU CHI); xóa đơn thì bỏ dòng đó khỏi báo cáo
    const suaGoc = window.suaHoaDon, xoaXong = window.xuLyDongBoSauKhiXoa;
    if (suaGoc) window.suaHoaDon = ma => { root.classList.remove('open'); suaGoc(ma); };
    if (xoaXong) window.xuLyDongBoSauKhiXoa = ma => {
      xoaXong(ma);
      data = data.filter(d => d.hoaDon !== ma);
      if (root.classList.contains('open')) renderList();
    };
    const src = $('crm-btn');
    const btn = src ? src.cloneNode(true) : document.createElement('button');
    btn.id = 'bc-btn'; btn.type = 'button'; btn.removeAttribute('style'); btn.classList.remove('pop', 'active');
    btn.innerHTML = '<span data-icon="baocao"></span><span>BÁO CÁO</span>';   // icon lấy từ ICON_LIBRARY
    tab.after(btn);
    if (typeof renderIcons === 'function') renderIcons();

    const mq = window.matchMedia('(max-width:768px)');
    const onPage = () => { const el = $('gid-thuchi'); return !!el && el.getClientRects().length > 0; };
    let timer;
    const closePop = () => { btn.classList.remove('pop'); clearTimeout(timer); };

    // PC: chỉ hiện khi đang ở trang THU CHI. Mobile: ô vuông nhô lên phía trên nút THU CHI
    function sync() {
      // Mobile: ô vuông chỉ có icon, canh đúng giữa (ẩn chữ, bỏ lề thừa của menu)
      const [icon, label] = btn.children;
      if (label) label.style.cssText = mq.matches ? 'display:none!important' : '';
      if (icon) icon.style.cssText = mq.matches ? 'display:flex!important;align-items:center!important;justify-content:center!important;width:26px!important;height:26px!important;margin:0!important;padding:0!important;position:static!important;transform:none!important' : '';
      const img = btn.querySelector('img');
      if (img) img.style.cssText = mq.matches ? 'display:block!important;width:26px!important;height:26px!important;margin:0!important' : '';
      if (mq.matches) {
        const r = tab.getBoundingClientRect();
        const css = { position: 'fixed', display: 'flex', left: (r.left + r.width / 2 - 27) + 'px', bottom: 'var(--crm-pop-bottom,72px)', top: 'auto',
          width: '54px', height: '54px', 'min-width': '0', 'min-height': '0', 'flex-direction': 'row', gap: '0', 'line-height': '0', padding: '0', margin: '0', 'align-items': 'center', 'justify-content': 'center',
          'border-radius': '14px', background: '#fff', border: '1px solid #e4e4e7', 'box-shadow': '0 6px 18px rgba(0,0,0,.18)', 'font-size': '0' };
        Object.entries(css).forEach(([k, v]) => btn.style.setProperty(k, v, 'important'));
        if (!onPage()) closePop();
      } else {
        btn.removeAttribute('style');
        btn.style.setProperty('display', onPage() ? 'flex' : 'none', 'important');
      }
    }

    tab.addEventListener('click', () => {
      if (!mq.matches) return;
      const show = !btn.classList.contains('pop'); closePop();
      if (show) { btn.classList.add('pop'); timer = setTimeout(closePop, 5000); }
    });
    document.addEventListener('click', e => {
      setTimeout(sync, 50);   // chuyển trang xong mới ẩn/hiện
      if (!e.target.closest('#btn-t') && !e.target.closest('#bc-btn')) closePop();
    }, true);
    mq.addEventListener?.('change', sync);

    btn.addEventListener('click', () => {
      const r = btn.getBoundingClientRect(); closePop(); cloneCSS();
      root.style.setProperty('--crm-dx', Math.round(r.left + r.width / 2 - innerWidth / 2) + 'px');
      root.style.setProperty('--crm-dy', Math.round(r.top + r.height / 2 - innerHeight / 2) + 'px');
      shown = PAGE; render();
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
      load();
    });
    sync();
  }

  document.readyState === 'complete' ? init() : window.addEventListener('load', init);
})();