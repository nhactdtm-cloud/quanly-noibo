/* =====================================================================
   crm.js  -  Bảng CRM cho R199 (bản tự động)
   - Hệ thống tự lấy khách từ Firebase nhánh r199k, không giao việc thủ công
   - Chỉ còn 1 bảng: TRÌNH TỰ CHĂM SÓC KHÁCH HÀNG
     Cột: STT | GID | TÊN KHÁCH HÀNG | GÓI ĐĂNG KÍ | HẾT HẠN NGÀY | ĐÃ GỬI THÔNG BÁO (tích)
   Dữ liệu ghi Firebase:
     crm/care/{idKhach} = { done:true, endDate, doneAt }
   Khách gia hạn (ngày hết hạn đổi) -> tự quay về "chưa gửi".
   ===================================================================== */
(function () {
  'use strict';
  const SELF = document.currentScript;   // để biết đường dẫn crm.js -> nạp crm.css cùng thư mục

  // Dùng REST + EventSource giống R199kModule (không cần thư viện firebase SDK)
  const FB_URL = String((typeof R199kModule !== 'undefined' && R199kModule.FB_URL) ||
    'https://noibo-nhactdtm-default-rtdb.asia-southeast1.firebasedatabase.app/').replace(/\/$/, '');
  const FB_KEY = (typeof R199kModule !== 'undefined' && R199kModule.FB_KEY) || '';
  const fbUrl = path => FB_URL + '/' + path + '.json' + (FB_KEY ? '?auth=' + FB_KEY : '');
  const fbGet = path => fetch(fbUrl(path)).then(r => r.ok ? r.json()
    : Promise.reject(new Error('HTTP ' + r.status + (r.status === 401 || r.status === 403 ? ' (không có quyền đọc, kiểm tra Firebase Rules)' : ''))));

  // ===== DÁN LINK CỦA BẠN VÀO ĐÂY (để trống '' thì link sẽ tự ẩn) =====
  const LINK_URL   = '';
  const LINK_LABEL = 'Mở link';

  const CFG = {
    path: 'r199k_members',   // r199k_members/{gid}/{hoaDon}
    keys: {
      name:   ['name', 'ten', 'tenkh', 'tenkhachhang', 'khachhang', 'customer'],
      gmail:  ['gmail', 'email', 'mail'],
      gid:    ['gid', 'magid'],
      goi:    ['goi', 'goidangky', 'package', 'plan'],
      start:  ['start', 'ngaybatdau', 'batdau'],
      end:    ['end', 'enddate', 'ngayketthuc', 'ketthuc', 'han', 'hethan', 'expire', 'expiredate'],
      phone:  ['phone', 'sdt', 'sodienthoai'],
      status: ['status', 'trangthai'],
      tang:   ['thangtang']
    }
  };
  const FILTERS = [['today', 'Hôm nay'], ['3', '3 ngày tới'], ['7', '7 ngày tới'],
                   ['late', 'Đã quá hạn'], ['date', 'Chọn ngày...'], ['all', 'Tất cả']];
  const SENT = [['pending', 'Chưa hoàn thành'], ['done', '✓ HOÀN THÀNH']];   // chỉ 2 trạng thái
  const ROUNDS = [1, 2, 3];

  // ---------------- tiện ích ----------------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const FOLLOW_DAYS = 3;   // tích lần N xong -> tự hẹn việc gửi lần N+1 sau 3 ngày
  const vn = s => (s ? s.split('-').reverse().join('/') : '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);

  // ---------------- trạng thái ----------------
  let root = null;
  let customersRaw = null, customers = [], care = {}, custError = '';
  let fFilter = 'today', fDate = '', fQuery = '', fSent = 'pending';

  const slug = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const pick = (map, list) => { for (const k of list) { const v = map[k]; if (v !== undefined && v !== null && v !== '') return v; } return ''; };

  function parseDate(v) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'number') return ymd(new Date(v < 1e11 ? v * 1000 : v));
    const t = String(v).trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    m = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    if (/^\d{10,13}$/.test(t)) return ymd(new Date(t.length === 10 ? +t * 1000 : +t));
    return '';
  }
  const daysLeft = end => Math.round((new Date(end + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
  const fmtTime = ts => { const d = new Date(ts); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  // r199k_members/{gid}/{hoaDon} = các hóa đơn của 1 khách.
  // Mỗi khách chỉ lấy HÓA ĐƠN CUỐI: ngày bắt đầu mới nhất, bằng nhau thì ngày kết thúc mới nhất.
  function normalizeAll(raw) {
    const K = CFG.keys, out = [];
    Object.keys(raw || {}).forEach(gidKey => {
      const invs = raw[gidKey];
      if (!invs || typeof invs !== 'object') return;
      let best = null, bs = -1, be = -1;
      Object.keys(invs).forEach(hd => {
        const rec = invs[hd];
        if (!rec || typeof rec !== 'object') return;
        const map = {};
        Object.keys(rec).forEach(k => { map[slug(k)] = rec[k]; });
        const start = parseDate(pick(map, K.start)), end = parseDate(pick(map, K.end));
        const sv = start ? Date.parse(start) : 0, ev = end ? Date.parse(end) : 0;
        if (!best || sv > bs || (sv === bs && ev > be)) { best = { map, start, end }; bs = sv; be = ev; }
      });
      if (!best) return;
      const m = best.map;
      const c = {
        id: gidKey, gid: String(pick(m, K.gid) || gidKey), name: String(pick(m, K.name)),
        gmail: String(pick(m, K.gmail)), goi: String(pick(m, K.goi)), phone: String(pick(m, K.phone)),
        status: String(pick(m, K.status)), end: best.end, tang: +pick(m, K.tang) || 0
      };
      if (!c.name) c.name = c.gid;
      // hóa đơn cuối là "HỦY ĐĂNG KÝ" (goi = HẾT HẠN) thì không cần chăm sóc
      c.cancelled = /cancel|huy|ngung/.test(slug(c.status)) || /^(hethan|huydangky)$/.test(slug(c.goi));
      out.push(c);
    });
    return out;
  }

  // đã gửi = có ghi nhận VÀ đúng chu kỳ hiện tại (gia hạn mới -> tự bỏ tích)
  // crm/care/{gid} = { endDate, l1:thờiGian, l2:thờiGian, l3:thờiGian }
  // Chỉ tính các lần gửi của đúng chu kỳ hiện tại (endDate khớp); khách gia hạn -> tự về chưa gửi
  const rounds = c => (care[c.id] && care[c.id].endDate === c.end) ? care[c.id] : {};
  // Việc kế tiếp: đã tích lần n-1, chưa tích lần n, và có ngày hẹn dn (do hệ thống tự tạo khi tích lần n-1)
  function nextJob(c) {
    const r = rounds(c);
    for (const n of [2, 3]) if (r['l' + (n - 1)] && !r['l' + n] && r['d' + n]) return { n, due: r['d' + n] };
    return null;
  }
  // HOÀN THÀNH = đã gửi đủ 3 lần thông báo -> tự ẩn khỏi danh sách "Chưa hoàn thành", nằm ở mục HOÀN THÀNH
  // Chỉ có 2 trạng thái:
  //  HOÀN THÀNH     = đã tích ít nhất 1 lần VÀ việc kế tiếp (nếu có) chưa tới ngày hẹn
  //  CHƯA HOÀN THÀNH = chưa tích lần nào, hoặc việc kế tiếp đã tới/qua ngày hẹn (tự quay lại sau 3 ngày)
  const isComplete = c => ROUNDS.some(n => rounds(c)['l' + n]) && !(nextJob(c) && daysLeft(nextJob(c).due) <= 0);

  // sắp xếp theo mốc gần nhất: ngày hết hạn hoặc ngày hẹn việc
  const key = c => { const j = nextJob(c); const e = c.end || '9999'; return j && j.due < e ? j.due : e; };

  function visibleCustomers() {
    const q = slug(fQuery);
    return customers.filter(c => {
      if (c.cancelled) return false;
      if (q && !slug([c.name, c.gmail, c.gid, c.phone].join(' ')).includes(q)) return false;
      if (fFilter === 'all') return true;
      const job = nextJob(c);
      const jd = job ? daysLeft(job.due) : null;          // < 0 = việc cũ đã trễ hạn, chưa làm
      const d = c.end ? daysLeft(c.end) : null;
      if (fFilter === 'today') return d === 0 || (jd !== null && jd <= 0);          // hạn hôm nay + việc hôm nay + việc cũ
      if (fFilter === '3') return (d !== null && d >= 0 && d <= 3) || (jd !== null && jd <= 3);
      if (fFilter === '7') return (d !== null && d >= 0 && d <= 7) || (jd !== null && jd <= 7);
      if (fFilter === 'late') return d !== null && d < 0;
      if (fFilter === 'date') return !!fDate && (c.end === fDate || (job && job.due === fDate));
      return true;
    }).sort((a, b) => key(a).localeCompare(key(b)));
  }

  function badge(c) {
    if (!c.end) return '';
    const d = daysLeft(c.end);
    return d < 0 ? `<span class="crm-badge late">Quá hạn ${-d} ngày</span>`
      : d === 0 ? '<span class="crm-badge today">Hôm nay</span>'
      : `<span class="crm-badge soon">Còn ${d} ngày</span>`;
  }

  // chỉ vẽ lại bảng (không vẽ lại ô tìm kiếm -> gõ không mất con trỏ)
  function renderList() {
    const box = $('crm-cus-list');
    if (!box) return;
    if (custError) { box.innerHTML = `<div class="crm-empty">Không đọc được dữ liệu khách: ${esc(custError)}</div>`; return; }
    if (customersRaw === null) { box.innerHTML = '<div class="crm-empty">Đang tải khách hàng...</div>'; return; }
    if (!customers.length) {
      box.innerHTML = `<div class="crm-empty">Chưa đọc được khách nào ở nhánh Firebase "<b>${esc(CFG.path)}</b>". Sửa <b>CFG.path</b> trong crm.js cho đúng.</div>`;
      return;
    }
    const base = visibleCustomers();
    const doneList = base.filter(isComplete), pendingList = base.filter(c => !isComplete(c));
    const rows = fSent === 'done' ? doneList : pendingList;
    const sel = $('crm-csent');
    if (sel) Array.from(sel.options).forEach(o => {
      const n = o.value === 'done' ? doneList.length : pendingList.length;
      o.textContent = SENT.find(f => f[0] === o.value)[1] + ' (' + n + ')';
    });
    const LIMIT = 300;
    const body = rows.slice(0, LIMIT).map((c, i) => {
      const sent = isComplete(c), r = rounds(c), job = nextJob(c);
      const st = sent ? '<span class="crm-badge soon">✓ HOÀN THÀNH</span>' : '';
      let jobHtml = '', jobDue = false;
      if (job) {
        const jd = daysLeft(job.due); jobDue = jd <= 0;
        const jb = jd < 0 ? `<span class="crm-badge late">Việc cũ · trễ ${-jd} ngày</span>`
          : jd === 0 ? '<span class="crm-badge today">Việc hôm nay</span>' : `<span class="crm-badge soon">Còn ${jd} ngày</span>`;
        jobHtml = `<div class="sub job">📌 Gửi thông báo lần ${job.n} · hẹn ${vn(job.due)} ${jb}</div>`;
      }
      const cells = ROUNDS.map(n => `<td class="c t-r" data-label="Lần ${n}"><input type="checkbox" class="crm-chk" data-sent="${esc(c.id)}" data-n="${n}" ${r['l' + n] ? 'checked' : ''} ${(n > 1 && !r['l' + (n - 1)]) || r['l' + (n + 1)] ? 'disabled title="Phải tích theo thứ tự: lần 1 → lần 2 → lần 3"' : ''}>
          ${r['l' + n] ? `<div class="sub">${fmtTime(r['l' + n])}</div>` : ''}</td>`).join('');
      return `<tr class="${sent ? 'sent' : ''} ${jobDue ? 'jobdue' : ''}">
        <td class="c t-stt">${i + 1}</td>
        <td class="t-gid" data-label="GID">${esc(c.gid)}</td>
        <td class="t-name" data-stt="${i + 1}"><b>${esc(c.name)}</b>${c.phone ? `<div class="sub"><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></div>` : ''}${st ? `<div class="sub st">${st}</div>` : ''}${jobHtml}</td>
        <td class="t-goi" data-label="Gói">${esc(c.goi)}${c.tang ? ` <span class="crm-badge soon">+${c.tang} tháng ưu đãi</span>` : ''}</td>
        <td class="t-end" data-label="Hết hạn">${c.end ? vn(c.end) : ''} ${badge(c)}</td>
        ${cells}
      </tr>`;
    }).join('');
    box.innerHTML = `<div class="crm-sum">Hiển thị ${rows.length} khách · chưa hoàn thành: ${pendingList.length} · hoàn thành: ${doneList.length}</div>
      <div class="crm-tblwrap"><table class="crm-tbl">
        <thead><tr><th rowspan="2">STT</th><th rowspan="2">GID</th><th rowspan="2">TÊN KHÁCH HÀNG</th><th rowspan="2">GÓI ĐĂNG KÍ</th><th rowspan="2">HẾT HẠN NGÀY</th><th colspan="3">ĐÃ GỬI THÔNG BÁO</th></tr>
          <tr><th class="sub2">LẦN 1</th><th class="sub2">LẦN 2</th><th class="sub2">LẦN 3</th></tr></thead>
        <tbody>${body || `<tr><td colspan="8" class="crm-empty">${fSent === 'done' ? 'Chưa có khách nào hoàn thành theo bộ lọc này.' : 'Không có khách nào chưa hoàn thành theo bộ lọc này 🎉'}</td></tr>`}</tbody>
      </table></div>` +
      (rows.length > LIMIT ? `<div class="crm-empty">Đang hiện ${LIMIT}/${rows.length} khách. Hãy tìm kiếm hoặc lọc để thu hẹp.</div>` : '');
  }

  function render() {
    root.querySelector('.crm-wrap').innerHTML = `
      <div class="crm-head"><h2>TRÌNH TỰ CHĂM SÓC KHÁCH HÀNG</h2>
        ${LINK_URL ? `<a class="crm-fb" target="_blank" rel="noopener" href="${esc(LINK_URL)}">${esc(LINK_LABEL)}</a>` : ''}</div>
      <div class="crm-card">
        <div class="crm-bar">
          <div><label>TÌM KHÁCH HÀNG</label><input id="crm-cq" value="${esc(fQuery)}" placeholder="Tên, Gmail, GID, SĐT..." autocomplete="off"></div>
          <div><label>HẾT HẠN</label><select id="crm-cfilter">
            ${FILTERS.map(f => `<option value="${f[0]}" ${fFilter === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}
          </select></div>
          ${fFilter === 'date' ? `<div><label>NGÀY HẾT HẠN</label><input type="date" id="crm-cdate" value="${fDate}"></div>` : ''}
          <div><label>THÔNG BÁO</label><select id="crm-csent">
            ${SENT.map(f => `<option value="${f[0]}" ${fSent === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}
          </select></div>
        </div>
        <div id="crm-cus-list"></div>
      </div>`;
    renderList();
  }

  function refreshView() {
    if (!root || !root.classList.contains('open')) return;
    renderList();
  }

  // ---------------- CSS (tự chèn) ----------------
  // Nạp crm.css (nằm cạnh crm.js). Nếu bạn đã tự thêm <link href="crm.css"> vào index.html thì bỏ qua.
  function injectCSS() {
    if ($('crm-css') || document.querySelector('link[href*="crm.css"]')) return;
    const l = document.createElement('link');
    l.id = 'crm-css'; l.rel = 'stylesheet';
    l.href = SELF && SELF.src ? SELF.src.replace(/crm\.js(\?.*)?$/, 'crm.css$1') : 'crm.css';
    document.head.appendChild(l);
  }

  function closeBtnHTML() {
    return (typeof UIButton !== 'undefined' && UIButton.closeModal)
      ? UIButton.closeModal('crm-close')
      : '<span id="crm-close" class="ui-close-btn">&times;</span>';
  }

  function buildRoot() {
    root = document.createElement('div');
    root.id = 'crm-root';
    root.innerHTML = '<div class="crm-book"><div class="crm-wrap"></div>' +
      '<div class="crm-cover"><b>CRM</b><small>CHĂM SÓC KHÁCH HÀNG</small></div>' +
      closeBtnHTML() + '</div>';
    document.body.appendChild(root);
    const x = $('crm-close');
    if (x) x.addEventListener('click', () => root.classList.remove('open'));
    root.addEventListener('click', e => { if (e.target === root) root.classList.remove('open'); });
    root.addEventListener('change', onChange);
    root.addEventListener('input', e => {
      if (e.target.id === 'crm-cq') { fQuery = e.target.value; renderList(); }
    });
  }

  function onChange(e) {
    const el = e.target;
    if (el.id === 'crm-cfilter') { fFilter = el.value; return render(); }
    if (el.id === 'crm-cdate') { fDate = el.value; return renderList(); }
    if (el.id === 'crm-csent') { fSent = el.value; return renderList(); }
    if (el.dataset.sent !== undefined) {            // tích / bỏ tích "đã gửi thông báo"
      const c = customers.find(x => x.id === el.dataset.sent);
      if (!c) return;
      const n = el.dataset.n, url = fbUrl('crm/care/' + c.id);
      { const r0 = rounds(c), k0 = +n;                                    // bắt buộc tích tuần tự 1 -> 2 -> 3
        if ((k0 > 1 && !r0['l' + (k0 - 1)]) || r0['l' + (k0 + 1)]) { el.checked = !el.checked; return; } }
      const fail = () => { alert('Không lưu được, kiểm tra mạng hoặc Firebase Rules (nhánh crm).'); loadCare(); };
      const v = Object.assign({ endDate: c.end }, rounds(c));   // chu kỳ cũ (đã gia hạn) bị bỏ
      const k = +n;
      let hen = '';
      if (el.checked) {
        v['l' + k] = Date.now();
        if (k < 3 && !v['l' + (k + 1)]) { hen = addDays(today(), FOLLOW_DAYS); v['d' + (k + 1)] = hen; }   // tự tạo việc lần k+1
      } else {
        delete v['l' + k];
        delete v['d' + (k + 1)];                                                                           // bỏ tích -> huỷ việc đã hẹn
      }
      const empty = !ROUNDS.some(k => v['l' + k]);
      if (empty) delete care[c.id]; else care[c.id] = v;
      renderList();
      const req = empty ? fetch(url, { method: 'DELETE' })
        : fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
      if (el.checked && typeof NotiModule !== 'undefined')
        NotiModule.show(hen
          ? `${c.name}: HOÀN THÀNH lần ${k}. Tự quay lại "Chưa hoàn thành" vào ${vn(hen)} để gửi lần ${k + 1}`
          : `${c.name}: HOÀN THÀNH`, 'success');
      return req.then(r => { if (!r.ok) throw 0; }).catch(fail);
    }
  }

  function loadCare() {
    return fbGet('crm/care').then(v => {
      care = v || {};
      Object.keys(care).forEach(id => { const x = care[id]; if (x && x.done && !x.l1) x.l1 = x.doneAt || Date.now(); });   // dữ liệu bản cũ = lần 1
      Object.keys(care).forEach(id => {                      // thiếu ngày hẹn -> hẹn sau 3 ngày kể từ lần tích trước
        const x = care[id]; if (!x) return;
        [2, 3].forEach(n => {
          if (x['l' + (n - 1)] && !x['l' + n] && !x['d' + n]) x['d' + n] = addDays(ymd(new Date(x['l' + (n - 1)])), FOLLOW_DAYS);
        });
      });
      refreshView();
    }).catch(() => {});
  }
  function loadCus() {
    return fbGet(CFG.path).then(v => {
      customersRaw = v || {}; customers = normalizeAll(customersRaw); custError = ''; refreshView();
    }).catch(err => { custError = (err && err.message) || 'lỗi kết nối'; refreshView(); });
  }
  // EventSource chỉ để biết "có thay đổi" -> tải lại (gộp nhiều thay đổi liên tiếp)
  function watch(path, fn) {
    try {
      let t;
      const es = new EventSource(fbUrl(path));
      const go = () => { clearTimeout(t); t = setTimeout(fn, 600); };
      es.addEventListener('put', go); es.addEventListener('patch', go);
    } catch (e) { /* không có realtime thì vẫn tải lần đầu */ }
  }

  // Ghi lại vị trí nút CRM để sổ phóng to / thu nhỏ đúng chỗ đó
  function setOrigin(r) {
    let cx = innerWidth / 2, cy = innerHeight;                       // dự phòng: mép dưới giữa màn hình
    if (r && (r.width || r.height)) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const book = root.querySelector('.crm-book');
    book.style.transition = 'none';                                   // đặt vị trí xuất phát ngay, không chạy hiệu ứng
    root.style.setProperty('--crm-dx', Math.round(cx - innerWidth / 2) + 'px');
    root.style.setProperty('--crm-dy', Math.round(cy - innerHeight / 2) + 'px');
    void book.offsetWidth;
    book.style.transition = '';
  }

  function openCRM() {
    render();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
  }

  function init() {
    injectCSS();
    buildRoot();

    let btn = $('crm-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'crm-btn'; btn.className = 'crm-float'; btn.textContent = 'CRM';
      document.body.appendChild(btn);
    }
    btn.addEventListener('click', () => {
      setOrigin(btn.getBoundingClientRect());   // lấy vị trí TRƯỚC khi nút mobile thụt xuống
      closePop(); openCRM();
    });

    // Mobile: bấm R199 thì CRM nhô lên, bấm lại / chỗ khác / sau 5 giây thì thụt xuống
    const mq = window.matchMedia('(max-width:768px)');
    const isSub = btn.classList.contains('m-sub');
    let popTimer;
    function closePop() { btn.classList.remove('pop'); clearTimeout(popTimer); }
    const g = $('btn-g');
    if (g && isSub) g.addEventListener('click', () => {
      if (!mq.matches) return;
      const show = !btn.classList.contains('pop');
      closePop();
      if (show) { btn.classList.add('pop'); popTimer = setTimeout(closePop, 5000); }
    });
    document.addEventListener('click', e => {
      if (!btn.classList.contains('pop')) return;
      if (e.target.closest('#btn-g') || e.target.closest('#crm-btn')) return;
      closePop();
    });

    loadCare(); loadCus();
    watch('crm/care', loadCare);
    watch(CFG.path, loadCus);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();