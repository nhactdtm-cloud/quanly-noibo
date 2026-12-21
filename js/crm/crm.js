/* =====================================================================
   crm.js  -  Bảng CRM cho R199 (bản tự động)
   - Hệ thống tự lấy khách từ Firebase nhánh r199k, không giao việc thủ công
   - Chỉ còn 1 bảng: TRÌNH TỰ CHĂM SÓC KHÁCH HÀNG
     Cột: STT | GID | TÊN KHÁCH HÀNG | GÓI ĐĂNG KÍ | HẾT HẠN NGÀY | ĐÃ GỬI THÔNG BÁO (lần 1, lần 2) | TRẠNG THÁI
   Dữ liệu ghi Firebase:
     crm/care/{idKhach} = { endDate, l1,l2 (giờ tích), b1,b2 (người tích), d2,d3 (ngày hẹn),
                            l3,b3,k3 = lần chốt: k3 = 'RENEW' (GIA HẠN MỚI) | 'CANCEL' (HỦY ĐĂNG KÍ);
                            chọn xong = "CHỜ NHẬP R199"; chỉ khi bấm NHẬP DỮ LIỆU BẢNG (hóa đơn mới) mới tính HOÀN THÀNH }
     crm/fin/{idKhach}  = bản chụp lúc chốt, giữ lại để dòng vẫn hiện ở HOÀN THÀNH sau khi nhập R199
     Xóa hóa đơn ở R199 -> RenewalModule tự xóa luôn crm/care + crm/fin liên quan
   Khách gia hạn (ngày hết hạn đổi) -> tự quay về "chưa gửi".
   Ai tích lần nào thì lần đó được GHI TÊN người tích; người khác không sửa / bỏ tích được.
   Việc Lần 2 đã tới hạn (hoặc đã tích Lần 2) -> ô Lần 1 bị KHÓA.

   Bộ lọc THÔNG BÁO có 3 mục:
     - Chưa hoàn thành : cần làm việc (chưa tích, hoặc việc kế tiếp đã tới hạn, hoặc chờ nhập R199)
     - ✓ HOÀN THÀNH   : đã tích và việc kế tiếp chưa tới hạn, hoặc đã chốt + nhập R199
     - Đã hủy đăng kí  : khách đã chốt HỦY (lọc theo NGÀY HỦY)

   Bộ lọc HẾT HẠN "Chọn ngày...": coi ngày đã chọn GIỐNG NHƯ "HÔM NAY".
     Mọi phép tính (hết hạn hôm nay, việc hẹn tới hạn, việc trễ, nhãn "Còn N ngày"...) lấy ngày đó làm mốc.
     Chọn ngày QUÁ KHỨ: chỉ xem, riêng ô LẦN 1 được TÍCH BÙ khi khách chưa có bản ghi chăm sóc nào
     (giờ tích ghi = ngày đã chọn + giờ phút hiện tại, ngày hẹn lần 2 tính từ ngày đã chọn).
   ===================================================================== */
(function () {
  'use strict';
  const SELF = document.currentScript;   // để biết đường dẫn crm.js -> nạp crm.css cùng thư mục

  // Dùng REST + EventSource giống R199kModule (không cần thư viện firebase SDK)
  const FB_URL = String(FirebaseConfig.URL).replace(/\/$/, '');
  const FB_KEY = FirebaseConfig.KEY || '';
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
                   ['date', 'Chọn ngày...'], ['all', 'Tất cả']];
  const SENT = [['pending', 'Chưa hoàn thành'], ['done', '✓ HOÀN THÀNH'], ['cancel', 'Đã hủy đăng kí']];
  const ROUNDS = [1, 2, 3];
  // Mẫu tin nhắn tự SAO CHÉP khi tích LẦN 1.  {name} = tên khách, {gid} = mã GID  (sửa câu chữ ở đây)
  const MSG_L1 = `Kính chào khách hàng {name}
ID {gid}

Quý khách đã tới hạn thanh toán, vui lòng cập nhật thanh toán bên em tiếp tục gia hạn nhóm cho mình.

Bên em để thời gian chờ là 3 ngày, hết 3 ngày nếu không còn nhu cầu quan tâm nhóm bên em sẽ thông báo & rời nhóm ạ.

Em cảm ơn`;

  // Mẫu tin nhắn tự SAO CHÉP khi tích LẦN 2
  const MSG_L2 = `Đã hết thời gian chờ, bên em xin rời nhóm để bảo toàn quyền lợi cho hoạt động khách hàng nhóm ạ.

Cảm ơn anh chị đã dành sự ưu ái cho bên em`;

  const KQ_TEXT = { RENEW: 'GIA HẠN MỚI', CANCEL: 'HỦY ĐĂNG KÍ' };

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
  // Sao chép vào bộ nhớ tạm (có phương án dự phòng khi trình duyệt không cho dùng clipboard API)
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }
  const note = (m, t) => { if (typeof NotiModule !== 'undefined') NotiModule.show(m, t); else alert(m); };

  // ---------------- người thao tác + khóa theo người tích ----------------
  // Tài khoản được sửa mọi lần tích (kể cả của người khác), tránh bị kẹt khi nhân viên nghỉ.
  // Muốn khóa tuyệt đối theo người tích thì đổi thành [].
  const OVERRIDE = ['ADMIN'];
  const me = () => String((typeof UserModule !== 'undefined' && UserModule.uName) || 'ADMIN');
  const same = (a, b) => String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
  // by = người đã tích lần đó. Không có by (dữ liệu cũ) -> ai cũng sửa được.
  const isMaster = () => typeof UserModule !== 'undefined' && same(UserModule.uRole || '', 'MASTER');
  const canEdit = by => !by || isMaster() || same(by, me()) || OVERRIDE.some(x => same(x, me()));

  // ---------------- trạng thái ----------------
  let root = null;
  let customersRaw = null, customers = [], care = {}, fin = {}, custError = '';   // fin = lịch sử các lần CHỐT (gia hạn mới / hủy đăng kí)
  let skipPop = false;   // đang tự chuyển sang R199 -> không nhô bong bóng CRM trên mobile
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
  // Mốc tính "hôm nay": đang lọc "Chọn ngày..." và đã chọn ngày -> coi ngày đó là hôm nay
  const refDay = () => (fFilter === 'date' && fDate) ? fDate : today();
  const daysLeft = end => Math.round((new Date(end + 'T00:00:00') - new Date(refDay() + 'T00:00:00')) / 864e5);
  // ===== XEM LẠI NGÀY QUÁ KHỨ =====
  // Chọn ngày < hôm nay -> dựng lại trạng thái của NGÀY ĐÓ: bỏ mọi lần tích / chốt xảy ra SAU ngày đó
  // (giờ tích l1,l2,l3 đã lưu sẵn trong crm/care + crm/fin) rồi chạy lại đúng logic "Hôm nay".
  const asOfTs = () => (fFilter === 'date' && fDate && fDate < today()) ? new Date(fDate + 'T23:59:59.999').getTime() : 0;
  function mask(x) {
    const t = asOfTs();
    if (!x || !t) return x;
    const o = Object.assign({}, x);
    [1, 2, 3].forEach(n => { if (o['l' + n] && o['l' + n] > t) { delete o['l' + n]; delete o['b' + n]; } });
    if (!o.l3) delete o.k3;
    delete o.d3;
    if (o.l1) { if (!o.d2) o.d2 = addDays(ymd(new Date(o.l1)), FOLLOW_DAYS); } else delete o.d2;
    return o;
  }
  const fmtTime = ts => { const d = new Date(ts); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  // ---- Tích bù LẦN 1 ở ngày quá khứ ----
  // Chỉ cho tích Lần 1 khi khách chưa có bản ghi chăm sóc / chốt nào của chu kỳ này (tránh đè dữ liệu chu kỳ mới)
  const pastOk = c => !!asOfTs() && !c.archived && !care[c.id] && !(fin[c.id] && fin[c.id].endDate === cycEnd(c));
  // Ngày quá khứ: cột TRẠNG THÁI (chốt GIA HẠN / HỦY) được chọn khi chưa archived và không đè dữ liệu của chu kỳ khác
  const pastDecOk = c => !!asOfTs() && !c.archived && (!care[c.id] || care[c.id].endDate === cycEnd(c));
  // Giờ tích khi tích bù: đúng ngày đang xem + giờ phút hiện tại
  function stampTs() {
    if (!asOfTs()) return Date.now();
    const n = new Date(), d = new Date(fDate + 'T00:00:00');
    d.setHours(n.getHours(), n.getMinutes(), n.getSeconds());
    return d.getTime();
  }

  // r199k_members/{gid}/{hoaDon} = các hóa đơn của 1 khách.
  // Mỗi khách chỉ lấy HÓA ĐƠN CUỐI: ngày bắt đầu mới nhất, bằng nhau thì ngày kết thúc mới nhất.
  // Đồng thời giữ lại c.hist = ngày hết hạn của MỌI hóa đơn (không phải hóa đơn hủy) để lọc "Chọn ngày".
  // Dựng 1 khách từ 1 hóa đơn được chọn (b = {map,start,end})
  function buildCus(gidKey, b, hist, all) {
    const K = CFG.keys, m = b.map;
    const c = {
      id: gidKey, gid: String(pick(m, K.gid) || gidKey), name: String(pick(m, K.name)),
      gmail: String(pick(m, K.gmail)), goi: String(pick(m, K.goi)), phone: String(pick(m, K.phone)),
      status: String(pick(m, K.status)), end: b.end, start: b.start, tang: +pick(m, K.tang) || 0, hist, all
    };
    if (!c.name) c.name = c.gid;
    // hóa đơn cuối là "HỦY ĐĂNG KÝ" (goi = HẾT HẠN) thì không cần chăm sóc
    c.cancelled = /cancel|huy|ngung/.test(slug(c.status)) || /^(hethan|huydangky)$/.test(slug(c.goi));
    return c;
  }

  function normalizeAll(raw) {
    const K = CFG.keys, out = [];
    Object.keys(raw || {}).forEach(gidKey => {
      const invs = raw[gidKey];
      if (!invs || typeof invs !== 'object') return;
      let best = null, bs = -1, be = -1;
      const hist = [], all = [];
      Object.keys(invs).forEach(hd => {
        const rec = invs[hd];
        if (!rec || typeof rec !== 'object') return;
        const map = {};
        Object.keys(rec).forEach(k => { map[slug(k)] = rec[k]; });
        const start = parseDate(pick(map, K.start)), end = parseDate(pick(map, K.end));
        const sv = start ? Date.parse(start) : 0, ev = end ? Date.parse(end) : 0;
        const isCancelInv = /cancel|huy|ngung/.test(slug(String(pick(map, K.status)))) || /^(hethan|huydangky)$/.test(slug(String(pick(map, K.goi))));
        if (end && !isCancelInv) hist.push({ end, goi: String(pick(map, K.goi)) });
        const inv = { map, start, end, cancel: isCancelInv };
        all.push(inv);                                                      // giữ MỌI hóa đơn để dựng lại trạng thái của 1 ngày bất kỳ
        if (!best || sv > bs || (sv === bs && ev > be)) { best = inv; bs = sv; be = ev; }
      });
      if (!best) return;
      // Hóa đơn HỦY cũ (dữ liệu cũ ghi end = "HỦY NGAY" nên không có ngày): mượn ngày kết thúc của hóa đơn thật liền trước đó
      all.forEach(inv => {
        if (!inv.cancel || inv.end) return;
        let pv = null;
        all.forEach(o => {
          if (o === inv || o.cancel || !o.end || !o.start || !inv.start || o.start > inv.start) return;
          if (!pv || o.start > pv.start || (o.start === pv.start && o.end > pv.end)) pv = o;
        });
        if (pv) inv.end = pv.end;
      });
      out.push(buildCus(gidKey, best, hist, all));
    });
    return out;
  }

  // Danh sách khách theo NGÀY ĐANG XEM.
  //  - Hôm nay / ngày tương lai / bộ lọc khác: khách với hóa đơn cuối hiện tại.
  //  - Chọn ngày trong QUÁ KHỨ: với mỗi GID, quét các hóa đơn và lấy HÓA ĐƠN CUỐI tính đến hết ngày đó
  //    (hóa đơn có ngày bắt đầu <= ngày chọn). Hóa đơn gia hạn / hủy tạo SAU ngày đó coi như chưa có.
  function custList() {
    if (!asOfTs()) return customers;
    const X = fDate, out = [];
    customers.forEach(c => {
      let b = null, bs = -1, be = -1;
      (c.all || []).forEach(inv => {
        if (!inv.start || inv.start > X) return;
        const sv = Date.parse(inv.start), ev = inv.end ? Date.parse(inv.end) : 0;
        if (!b || sv > bs || (sv === bs && ev > be)) { b = inv; bs = sv; be = ev; }
      });
      if (b) out.push(buildCus(c.id, b, c.hist, c.all));
    });
    return out;
  }

  // đã gửi = có ghi nhận VÀ đúng chu kỳ hiện tại (gia hạn mới -> tự bỏ tích)
  // crm/care/{gid} = { endDate, l1:thờiGian, b1:ngườiTích, l2.., b2.., l3.., b3.. }
  // Chỉ tính các lần gửi của đúng chu kỳ hiện tại (endDate khớp); khách gia hạn -> tự về chưa gửi
  const rounds = c => {
    if (c.rr) return mask(c.rr);
    const x = care[c.id];
    if (x && (x.endDate === c.end || holdsJob(c))) return mask(x);
    const f = fin[c.id];   // xem ngày cũ: bản ghi chăm sóc đã bị chu kỳ mới ghi đè -> lấy bản chụp lúc chốt
    if (asOfTs() && f && f.endDate === c.end) return mask({ endDate: f.endDate, l1: f.l1, b1: f.b1, l2: f.l2, b2: f.b2, l3: f.at, b3: f.by, k3: f.k });
    return mask({});
  };
  // Khách có hóa đơn cuối là HẾT HẠN (coi như đã hủy) NHƯNG đang giữa quy trình chăm sóc (đã tích lần 1/2, chưa chốt):
  // vẫn phải hiện để làm nốt việc hẹn (lần 2 / chốt) khi tới ngày. Dùng bản ghi crm/care của chu kỳ cũ.
  function holdsJob(c) {
    const x = care[c.id];
    return !!(c.cancelled && x && x.endDate && x.endDate !== c.end && !x.l3 && (x.l1 || x.l2));
  }
  // ngày hết hạn của chu kỳ đang chăm sóc (khách giữ việc thì lấy từ bản ghi chăm sóc, không phải hóa đơn HẾT HẠN)
  const cycEnd = c => holdsJob(c) ? care[c.id].endDate : c.end;
  // Việc kế tiếp: đã tích lần n-1, chưa tích lần n, và có ngày hẹn dn (do hệ thống tự tạo khi tích lần n-1)
  function nextJob(c) {
    if (c.archived) return null;                             // dòng lưu trữ (đã gia hạn / hủy ở R199): không còn việc hẹn
    const r = rounds(c);
    if (r.l3) return null;                                   // đã chọn HỦY / GIA HẠN -> hết việc hẹn
    for (const n of [2]) if (r['l' + (n - 1)] && !r['l' + n] && r['d' + n]) return { n, due: r['d' + n] };   // chỉ hẹn việc lần 2; tích lần 2 xong KHÔNG hẹn thêm
    return null;
  }
  // 3 mục lọc THÔNG BÁO:
  //  HOÀN THÀNH     = (a) đã tích ít nhất lần 1/2 và việc kế tiếp chưa tới ngày hẹn, hoặc
  //                   (b) đã CHỐT gia hạn mới / hủy đăng kí VÀ nhân viên đã bấm NHẬP DỮ LIỆU BẢNG ở R199 (dòng archived)
  //  CHƯA HOÀN THÀNH = chưa tích lần nào, việc kế tiếp đã tới hạn, hoặc đã CHỌN gia hạn / hủy nhưng CHƯA nhập R199 ("⏳ CHỜ NHẬP R199")
  //  ĐÃ GỬI THÔNG BÁO = mọi khách đã tích lần 1 hoặc lần 2 (không phụ thuộc việc kế tiếp đã tới hạn hay chưa)
  const isComplete = c => !!c.archived || (c.cancelled && !holdsJob(c)) || (!rounds(c).l3 && !rounds(c).l2 && !!rounds(c).l1 && !(nextJob(c) && daysLeft(nextJob(c).due) <= 0));   // đã tích lần 2 mà chưa chốt -> vẫn CHƯA hoàn thành, dòng đứng nguyên

  // sắp xếp theo mốc gần nhất: ngày hết hạn hoặc ngày hẹn việc
  const key = c => { const j = nextJob(c); const e = cycEnd(c) || '9999'; return j && j.due < e ? j.due : e; };

  function visibleCustomers() {
    const q = slug(fQuery);
    return custList().filter(c => {
      // Đang tìm kiếm: tìm trong TẤT CẢ khách (kể cả đã HỦY ĐĂNG KÍ), không áp bộ lọc hết hạn
      if (q) return slug([c.name, c.gmail, c.gid, c.phone].join(' ')).includes(q);
      if (c.cancelled && !holdsJob(c)) return false;       // danh sách thường: không hiện khách đã hủy (trừ khách còn việc hẹn dở)
      if (fFilter === 'all') return true;
      const job = nextJob(c), ce = cycEnd(c);
      const jd = job ? daysLeft(job.due) : null;          // < 0 = việc cũ đã trễ hạn, chưa làm
      const d = ce ? daysLeft(ce) : null;
      const l2open = !!(rounds(c).l2 && !rounds(c).l3);    // đã tích lần 2, chưa chốt: dòng vẫn hiện để chọn GIA HẠN / HỦY, không bị ẩn
      // "Chọn ngày" dùng chung nhánh với "Hôm nay" (daysLeft đã lấy ngày đã chọn làm mốc)
      if (fFilter === 'today' || fFilter === 'date') return d === 0 || l2open || (jd !== null && jd <= 0);   // hạn hôm nay + việc hôm nay + việc cũ
      if (fFilter === '3') return (d !== null && d >= 0 && d <= 3) || l2open || (jd !== null && jd <= 3);
      if (fFilter === '7') return (d !== null && d >= 0 && d <= 7) || l2open || (jd !== null && jd <= 7);
      return true;
    }).sort((a, b) => key(a).localeCompare(key(b)));
  }

  // Khách đã CHỐT (GIA HẠN MỚI / HỦY ĐĂNG KÍ) rồi nhân viên đã NHẬP DỮ LIỆU BẢNG ở R199 -> dữ liệu khách đổi (hạn mới / đã hủy)
  // nhưng bản ghi chốt vẫn được GIỮ và hiện ở mục HOÀN THÀNH (không bị ẩn). Dùng bản chụp crm/fin lúc chốt.
  function archivedRows(all) {   // all = true: bỏ qua bộ lọc hạn (dùng cho mục Đã hủy đăng kí)
    const q = slug(fQuery), live = {};
    customers.forEach(c => { live[c.id] = c; });
    return Object.keys(fin).map(id => fin[id]).filter(f => f && f.gid).map(f => ({
      id: f.id || f.gid, gid: f.gid, name: f.name || f.gid, goi: f.goi || '', phone: f.phone || '', gmail: f.gmail || '',
      end: f.endDate || '', tang: f.tang || 0, cancelled: false, archived: true,
      rr: { endDate: f.endDate, l1: f.l1, b1: f.b1, l2: f.l2, b2: f.b2, l3: f.at, b3: f.by, k3: f.k }
    })).filter(a => {
      const lv = live[a.id];
      if (lv && lv.end === a.end) return false;                       // chưa nhập R199: dòng khách đang hiện bình thường
      if (all) return true;
      if (q) return slug([a.name, a.gmail, a.gid, a.phone].join(' ')).includes(q);
      if (fFilter === 'all') return true;
      const f = fin[a.id], dd = daysLeft(ymd(new Date(f.at)));        // 0 = chốt đúng ngày mốc, -2 = chốt 2 ngày trước mốc
      const d = a.end ? daysLeft(a.end) : null;
      if (fFilter === 'today' || fFilter === 'date') return d === 0 || dd === 0;
      if (fFilter === '3') return (d !== null && d >= 0 && d <= 3) || (dd >= -3 && dd <= 0);
      if (fFilter === '7') return (d !== null && d >= 0 && d <= 7) || (dd >= -7 && dd <= 0);
      return true;
    });
  }

  // Chọn ngày: khách có hóa đơn hết hạn đúng ngày đó nhưng đã gia hạn (hóa đơn cuối đã đổi) -> hiện ở HOÀN THÀNH
  function renewedRows() {
    if (fFilter !== 'date' || !fDate || slug(fQuery)) return [];
    const out = [], seen = new Set();
    const add = (c, goi, rr) => { seen.add(c.id); out.push({ id: c.id, gid: c.gid, name: c.name, goi: goi || c.goi, phone: c.phone,
      gmail: c.gmail, end: fDate, tang: 0, cancelled: false, archived: true, renewed: true, rr,
      rBy: !!(c.start && c.start <= fDate) }); };   // rBy: hóa đơn mới đã bắt đầu từ ngày chọn -> coi như đã gia hạn / hủy lúc đó
    customers.forEach(c => {
      if (holdsJob(c)) return;                                        // khách còn việc hẹn dở đã nằm ở danh sách chính
      if (!c.cancelled && c.end === fDate) return;                    // đang hết hạn ngày này: đã có dòng thường
      if (fin[c.id] && fin[c.id].endDate === fDate) return;           // đã có dòng chốt từ crm/fin (archivedRows)
      // Nguồn 1: lịch sử hóa đơn (hóa đơn cũ có ngày kết thúc = ngày chọn)
      let h = (c.hist || []).find(x => x.end === fDate);
      if (!h && c.cancelled && c.end === fDate) h = { goi: '' };      // hóa đơn HỦY mang đúng ngày hết hạn này
      // Nguồn 2: bản ghi chăm sóc crm/care còn nhớ chu kỳ cũ (endDate = ngày chọn) dù hóa đơn cũ đã bị ghi đè khi gia hạn
      const cr = care[c.id];
      const fromCare = cr && cr.endDate === fDate && c.end !== fDate;
      if (!h && !fromCare) return;
      const rr = fromCare ? Object.assign({}, cr) : {};
      if (!rr.k3) rr.k3 = c.cancelled ? 'CANCEL' : 'RENEW';
      rr.endDate = fDate;
      add(c, h && h.goi, rr);
    });
    return out;
  }

  function badge(c) {
    if (!c.end) return '';
    const d = daysLeft(c.end);
    return d < 0 ? `<span class="crm-badge late">Quá hạn ${-d} ngày</span>`
      : d === 0 ? (asOfTs() ? '' : '<span class="crm-badge today">Hôm nay</span>')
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
    const ro = !!asOfTs();                                           // đang xem lại ngày quá khứ: chỉ xem (riêng Lần 1 được tích bù)
    const base = visibleCustomers();
    // Ngày quá khứ: khách đã được dựng theo hóa đơn cuối tại ngày đó nên không cần thêm dòng lưu trữ
    const arch = ro ? [] : archivedRows();
    const doneList = base.filter(isComplete).concat(arch).sort((a, b) => key(a).localeCompare(key(b)));
    const pendingList = base.filter(c => !isComplete(c));
    // Đã hủy đăng kí = các lần CHỐT 'HỦY ĐĂNG KÍ' (đã nhập R199) + khách có hóa đơn cuối là HỦY; mới hủy nằm trên cùng
    const finCancel = archivedRows(true).filter(a => a.rr.k3 === 'CANCEL');
    const idsFin = new Set(finCancel.map(a => a.id));
    // Mục này lọc theo NGÀY HỦY (ngày bấm chốt): Hôm nay / Chọn ngày = hủy đúng ngày mốc, 3 / 7 ngày = hủy trong 3 / 7 ngày qua, Tất cả = toàn bộ
    const cancelHit = c => {
      if (fFilter === 'all') return true;
      const t = rounds(c).l3; if (!t) return false;                  // khách hủy từ trước, không có ngày chốt -> chỉ hiện ở "Tất cả"
      const day = ymd(new Date(t)), dd = daysLeft(day);              // 0 = đúng ngày mốc, -2 = 2 ngày trước mốc
      if (fFilter === 'today' || fFilter === 'date') return dd === 0;
      if (fFilter === '3') return dd >= -3 && dd <= 0;
      if (fFilter === '7') return dd >= -7 && dd <= 0;
      return true;
    };
    const cancelList = finCancel.concat(custList().filter(c => c.cancelled && !holdsJob(c) && !idsFin.has(c.id))).filter(cancelHit)
      .sort((a, b) => (rounds(b).l3 || 0) - (rounds(a).l3 || 0));
    const searching = !!slug(fQuery);
    const rows = searching ? base.concat(arch)                       // tìm kiếm: hiện hết, bỏ qua lọc trạng thái
      : (fSent === 'done' ? doneList : fSent === 'cancel' ? cancelList : pendingList);
    const cnt = { pending: pendingList.length, done: doneList.length, cancel: cancelList.length };
    const lf = $('crm-lbl-f'); if (lf) lf.textContent = fSent === 'cancel' ? 'NGÀY HỦY' : 'HẾT HẠN';
    const sel = $('crm-csent');
    if (sel) Array.from(sel.options).forEach(o => {
      o.textContent = SENT.find(f => f[0] === o.value)[1] + ' (' + cnt[o.value] + ')';
    });
    const LIMIT = 300;
    const body = rows.slice(0, LIMIT).map((c, i) => {
      const sent = isComplete(c), r = rounds(c), job = nextJob(c);
      const dead = c.cancelled && !holdsJob(c), ce = cycEnd(c);   // dead = đã hủy hẳn; khách còn việc hẹn dở thì hiện như khách thường
      // nhãn dưới tên: khách đã chốt thì nhãn nằm ở cột TRẠNG THÁI, không lặp lại ở đây
      const st = dead ? '<span class="crm-badge late">ĐÃ HỦY ĐĂNG KÍ</span>'
        : (sent && !r.l3) ? '<span class="crm-badge soon">✓ HOÀN THÀNH</span>' : '';
      let jobHtml = '', jobDue = false;
      if (job) {
        const jd = daysLeft(job.due); jobDue = jd <= 0;
        const jb = jd < 0 ? `<span class="crm-badge late">Việc cũ · trễ ${-jd} ngày</span>`
          : jd === 0 ? '<span class="crm-badge today">Việc hôm nay</span>' : `<span class="crm-badge soon">Còn ${jd} ngày</span>`;
        jobHtml = `<div class="sub job">${job.n === 3 ? 'Chốt: hủy đăng kí / gia hạn mới' : 'Gửi thông báo lần ' + job.n} · hẹn ${vn(job.due)} ${jb}</div>`;
      }
      if (!job && r.l2 && !r.l3 && !c.archived)    // đã tích lần 2, chưa chốt: ghi rõ NGÀY đã gửi lần 2 (không hẹn thêm)
        jobHtml = `<div class="sub job">Đã gửi lần 2 · ${fmtTime(r.l2)}${r.b2 ? ' · ' + esc(r.b2) : ''}</div>`;
      const cells = [1, 2].map(n => {
        const by = r['b' + n];
        const locked = !!r['l' + n] && !canEdit(by);                                   // lần này do người khác tích
        const seqLock = !isMaster() && ((n === 2 && !r.l1) || (n === 1 && (r.l2 || jobDue)));      // phải tích tuần tự 1 -> 2; việc lần 2 đã tới hạn -> khóa lần 1
        const title = locked ? `Chỉ ${by} (người đã tích) mới sửa được`
          : (n === 1 && jobDue && !r.l2) ? 'Đã tới việc lần 2, không thể sửa lần 1'
          : seqLock ? 'Phải tích theo thứ tự: lần 1 → lần 2' : '';
        const off = locked || seqLock || c.archived || (ro && !(n === 1 && pastOk(c)));   // ngày quá khứ: riêng Lần 1 được tích bù khi chưa có dữ liệu
        return `<td class="c t-r" data-label="Lần ${n}"><input type="checkbox" class="crm-chk" data-sent="${esc(c.id)}" data-n="${n}" ${r['l' + n] ? 'checked' : ''} ${off ? `disabled title="${esc(ro ? 'Đang xem lại ngày ' + vn(fDate) + ' (chỉ xem)' : c.archived ? (c.renewed ? 'Khách đã gia hạn ở R199' : 'Đã chốt và đã nhập R199') : title)}"` : ''}>
          ${r['l' + n] ? `<div class="sub">${fmtTime(r['l' + n])}${by ? ' · ' + esc(by) : ''}${locked ? ' 🔒' : ''}</div>` : ''}</td>`;
      }).join('');
      // Cột TRẠNG THÁI: chọn GIA HẠN MỚI / HỦY ĐĂNG KÍ. Chọn xong chỉ gắn nhãn HOÀN THÀNH, dòng vẫn ở nguyên chỗ.
      const kq = r.k3 || (dead ? 'CANCEL' : ''), by3 = r.b3;    // khách đã hủy ở R199 -> tự hiện HỦY ĐĂNG KÍ
      const decCell = `<td class="c t-r t-dec" data-label="Trạng thái">
          <select class="crm-dec ${kq === 'RENEW' ? 'renew' : kq === 'CANCEL' ? 'cancel' : ''}" data-dec="${esc(c.id)}" ${c.archived || (ro && !pastDecOk(c)) ? 'disabled' : ''}>
            <option value="">— Chọn —</option>
            <option value="RENEW" ${kq === 'RENEW' ? 'selected' : ''}>${KQ_TEXT.RENEW}</option>
            <option value="CANCEL" ${kq === 'CANCEL' ? 'selected' : ''}>${KQ_TEXT.CANCEL}</option></select>
          ${r.l3 ? (c.archived ? '<div class="st2"><span class="crm-badge soon">✓ HOÀN THÀNH</span></div>'
            : '<div class="st2"><span class="crm-badge today">⏳ CHỜ NHẬP R199</span></div>') : ''}
          ${r.k3 && !c.archived && (!ro || pastDecOk(c)) ? `<div><button type="button" class="crm-go" data-open="${esc(c.id)}">↗ Mở R199</button></div>` : ''}
          ${c.archived ? '<div class="sub">✓ Đã nhập R199</div>' : ''}
          ${r.l3 ? `<div class="sub">${fmtTime(r.l3)}${by3 ? ' · ' + esc(by3) : ''}</div>` : ''}</td>`;
      return `<tr class="${sent ? 'sent' : ''} ${jobDue ? 'jobdue' : ''} ${c.archived ? 'arch' : ''}">
        <td class="c t-stt">${i + 1}</td>
        <td class="t-gid" data-label="GID" data-copy="${esc(c.gid)}" title="Bấm để sao chép GID">${esc(c.gid)}</td>
        <td class="t-name" data-stt="${i + 1}"><b>${esc(c.name)}</b>${c.phone ? `<div class="sub"><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></div>` : ''}${st ? `<div class="sub st">${st}</div>` : ''}${jobHtml}</td>
        <td class="t-goi" data-label="Gói">${esc(dead ? 'HỦY ĐĂNG KÍ' : c.goi)}${c.tang ? ` <span class="crm-badge soon">+${c.tang} tháng ưu đãi</span>` : ''}</td>
        <td class="t-end" data-label="Hết hạn">${ce ? vn(ce) : (dead ? 'HỦY NGAY' : '')} ${c.archived ? '' : badge(Object.assign({}, c, { end: ce }))}</td>
        ${cells}${decCell}
      </tr>`;
    }).join('');
    const nPending = pendingList.length;
    box.innerHTML = `${ro && !searching ? `<div class="crm-sum"><b>Đang xem lại ngày ${vn(fDate)}</b> · mỗi GID lấy hóa đơn cuối tính đến ngày đó, tính như ngày đó là hôm nay (chỉ xem; riêng ô LẦN 1 và cột TRẠNG THÁI được thao tác bù)</div>` : ''}<div class="crm-sum">${searching ? `Tìm thấy ${rows.length} khách (tìm trong tất cả khách, kể cả đã hủy đăng kí) · ` : `Hiển thị ${rows.length} khách · `}chưa hoàn thành: ${nPending} · hoàn thành: ${doneList.length}</div>
      <div class="crm-tblwrap"><table class="crm-tbl">
        <thead><tr><th rowspan="2">STT</th><th rowspan="2">GID</th><th rowspan="2">TÊN KHÁCH HÀNG</th><th rowspan="2">GÓI ĐĂNG KÍ</th><th rowspan="2">HẾT HẠN NGÀY</th><th colspan="2">ĐÃ GỬI THÔNG BÁO</th><th rowspan="2">TRẠNG THÁI</th></tr>
          <tr><th class="sub2">LẦN 1</th><th class="sub2">LẦN 2</th></tr></thead>
        <tbody>${body || `<tr><td colspan="8" class="crm-empty">${searching ? 'Không tìm thấy khách hàng nào khớp.' : fSent !== 'pending' ? (fSent === 'cancel' ? 'Chưa có khách nào hủy đăng kí.' : 'Chưa có khách nào khớp bộ lọc này.') : 'Không có khách nào chưa hoàn thành theo bộ lọc này '}</td></tr>`}</tbody>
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
          <div><label id="crm-lbl-f">HẾT HẠN</label><select id="crm-cfilter">
            ${FILTERS.map(f => `<option value="${f[0]}" ${fFilter === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}
          </select></div>
          ${fFilter === 'date' ? `<div><label>NGÀY</label><input type="date" id="crm-cdate" value="${fDate}"></div>` : ''}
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
  // Toàn bộ giao diện (kể cả ô chọn TRẠNG THÁI, nút "Mở R199") nằm trong crm.css.
  function injectCSS() {
    if ($('crm-css') || document.querySelector('link[href*="crm.css"]')) return;
    const l = document.createElement('link');
    l.id = 'crm-css'; l.rel = 'stylesheet';
    l.href = SELF && SELF.src ? SELF.src.replace(/crm\.js(\?.*)?$/, 'crm.css$1') : 'crm.css';
    document.head.appendChild(l);
  }

  // Nút CRM trên MOBILE: ô vuông trắng chỉ có icon (icon svg màu đen nên nền phải sáng), không dấu chấm / mũi nhọn.
  // Làm 2 lớp để chắc chắn thắng mọi CSS khác (crm.css, mobile.css...):
  //  1) <style> dùng selector có #id (độ ưu tiên cao) cho phần hiện/ẩn, mũi nhọn ::before/::after, kích thước icon
  //  2) fitBubble(): gắn style INLINE !important cho phần kích thước / màu / vị trí (inline luôn thắng CSS ngoài)
  function injectMobileFix() {
    if ($('crm-css-mobile')) return;
    const st = document.createElement('style');
    st.id = 'crm-css-mobile';
    st.textContent = `
html body #crm-btn.m-sub::before,html body #crm-btn.m-sub::after{content:none!important;display:none!important}   /* bỏ dấu chấm / mũi nhọn */
html body #crm-btn.m-sub .ui-icon-container{margin:0!important}
html body #crm-btn.m-sub svg{width:18px;height:18px;fill:#000}
@media(max-width:768px){
  html body #crm-btn.m-sub{opacity:0!important;visibility:hidden!important;pointer-events:none!important;
    transform:translateY(18px) scale(.85)!important;transform-origin:bottom left!important;z-index:9000!important;
    transition:transform .28s cubic-bezier(.2,1.3,.4,1),opacity .2s ease,visibility 0s linear .28s!important}
  html body #crm-btn.m-sub.pop{opacity:1!important;visibility:visible!important;pointer-events:auto!important;transform:none!important;
    transition:transform .28s cubic-bezier(.2,1.3,.4,1),opacity .2s ease,visibility 0s!important}
  html body #crm-btn.m-sub .ui-icon-img,html body #crm-btn.m-sub svg{width:26px!important;height:26px!important;display:block}
}`;
    document.head.appendChild(st);
  }

  // Gắn / gỡ style inline cho nút CRM theo kích thước màn hình (mobile: ô vuông 54px; PC: trả về kiểu menu bình thường)
  function fitBubble(btn) {
    if (!btn || !btn.classList.contains('m-sub')) return;
    const mq = window.matchMedia('(max-width:768px)');
    const P = {
      'position': 'fixed', 'left': 'var(--crm-pop-left,calc(18.75vw - 27px))', 'bottom': 'var(--crm-pop-bottom,72px)', 'top': 'auto', 'right': 'auto',
      'width': '54px', 'height': '54px', 'min-width': '0', 'min-height': '0', 'max-width': '54px',
      'padding': '0', 'margin': '0', 'gap': '0', 'flex': 'none',
      'display': 'flex', 'flex-direction': 'row', 'align-items': 'center', 'justify-content': 'center',
      'border-radius': '14px', 'background': '#fff', 'color': '#111',
      'border': '1px solid var(--b,#e4e4e7)', 'box-shadow': '0 6px 18px rgba(0,0,0,.18)',
      'font-size': '0', 'line-height': '0', 'overflow': 'visible'
    };
    const apply = () => Object.keys(P).forEach(k => mq.matches ? btn.style.setProperty(k, P[k], 'important') : btn.style.removeProperty(k));
    apply();
    if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
  }

  // Bảo đảm nút CRM luôn có icon: nếu thư viện icon chưa vẽ / thiếu file công-việc.svg thì dùng icon dự phòng
  const FALLBACK_ICON = '<span class="ui-icon-container"><svg viewBox="0 0 24 24" fill="#000"><path d="M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg></span>';
  function ensureIcon(btn) {
    if (!btn || !btn.classList.contains('m-sub')) return;
    const swap = () => {
      Array.from(btn.querySelectorAll('.ui-icon-container, [data-icon], img')).forEach(n => n.remove());
      btn.insertAdjacentHTML('afterbegin', FALLBACK_ICON);
    };
    const check = () => {
      const img = btn.querySelector('img');
      if (btn.querySelector('svg')) return;
      if (!img) return swap();                                        // chưa có icon nào
      if (img.complete && img.naturalWidth === 0) swap();             // file icon bị lỗi / không tồn tại
      else img.addEventListener('error', swap, { once: true });
    };
    setTimeout(check, 800);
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
      '<div class="crm-cover"><b>R199</b><small>QUẢN LÝ KHÁCH HÀNG</small></div>' +
      closeBtnHTML() + '</div>';
    document.body.appendChild(root);
    const x = $('crm-close');
    if (x) x.addEventListener('click', () => root.classList.remove('open'));
    root.addEventListener('click', e => {
      if (e.target === root) return root.classList.remove('open');
      const cp = e.target.closest('[data-copy]');                     // bấm vào GID = sao chép GID
      if (cp) {
        const gid = cp.dataset.copy;
        copyText(gid).then(() => {
          note('Đã copy mã GID: ' + gid, 'success');
          cp.classList.add('gid-copied'); setTimeout(() => cp.classList.remove('gid-copied'), 800);
        }).catch(() => note('Không copy được, hãy thử lại!', 'error'));
        return;
      }
      const o = e.target.closest('[data-open]');                     // mở lại R199 với lựa chọn đã lưu
      if (o) { const c = (asOfTs() ? custList() : customers).find(x => x.id === o.dataset.open); if (c && rounds(c).k3) openR199(c, rounds(c).k3); }
    });
    root.addEventListener('change', onChange);
    root.addEventListener('input', e => {
      if (e.target.id === 'crm-cq') { fQuery = e.target.value; renderList(); }
    });
  }

  function onChange(e) {
    const el = e.target;
    if (el.id === 'crm-cfilter') {
      fFilter = el.value;
      if (fFilter === 'date' && !fDate) fDate = today();   // vừa chọn "Chọn ngày..." -> mặc định là hôm nay
      return render();
    }
    if (el.id === 'crm-cdate') { fDate = el.value; return renderList(); }
    if (el.id === 'crm-csent') { fSent = el.value; return renderList(); }
    // Ngày quá khứ: chỉ xem, riêng LẦN 1 được tích bù khi khách chưa có bản ghi chăm sóc
    const pastTick = asOfTs() && (
      (el.dataset.sent !== undefined && +el.dataset.n === 1 &&
        (() => { const c0 = custList().find(x => x.id === el.dataset.sent); return !!c0 && pastOk(c0); })()) ||
      (el.dataset.dec !== undefined &&
        (() => { const c0 = custList().find(x => x.id === el.dataset.dec); return !!c0 && pastDecOk(c0); })()));
    if ((el.dataset.sent !== undefined || el.dataset.dec !== undefined) && asOfTs() && !pastTick) {
      if (el.type === 'checkbox') el.checked = !el.checked;
      note('Đang xem lại ngày cũ, chỉ tích bù được Lần 1 và chọn Trạng thái. Chọn "Hôm nay" để thao tác tiếp.', 'error');
      return renderList();
    }
    if (el.dataset.sent !== undefined) {            // tích / bỏ tích lần 1, lần 2
      const c = (asOfTs() ? custList() : customers).find(x => x.id === el.dataset.sent);
      if (!c) return;
      const k = +el.dataset.n, r0 = rounds(c), on = el.checked;
      // 1) bắt buộc tích tuần tự 1 -> 2; việc lần 2 đã tới hạn thì khóa lần 1
      const j = nextJob(c);
      const l2Due = !!(j && j.n === 2 && daysLeft(j.due) <= 0);
      if (!isMaster() && ((k === 2 && !r0.l1) || (k === 1 && (r0.l2 || l2Due)))) { el.checked = !on; return; }
      // 2) lần này do người khác tích -> không được sửa
      if (r0['l' + k] && !canEdit(r0['b' + k])) {
        el.checked = !on;
        note(`Lần ${k} do ${r0['b' + k]} ghi nhận, bạn không thể sửa`, 'error');
        return;
      }
      if (on) {                                   // tích LẦN 1 / LẦN 2 -> sao chép tin tương ứng
        const msg = (k === 1 ? MSG_L1 : MSG_L2).replace('{name}', c.name).replace('{gid}', c.gid);
        copyText(msg).catch(() => note('Không sao chép được tin nhắn, hãy thử lại!', 'error'));
      }
      return saveRound(c, k, on);
    }
    if (el.dataset.dec !== undefined) {             // chọn GIA HẠN MỚI / HỦY ĐĂNG KÍ: luôn cho chọn, chọn xong = gắn nhãn HOÀN THÀNH
      const c = (asOfTs() ? custList() : customers).find(x => x.id === el.dataset.dec);
      if (!c) return;
      const val = el.value;                          // rỗng = bỏ lựa chọn
      return saveRound(c, 3, !!val, val, () => openR199(c, val));
    }
  }

  // Lưu 1 lần (1, 2 hoặc 3-chốt) lên Firebase. Chỉ gửi phần thay đổi để không đè lần của người khác.
  function saveRound(c, k, on, kq, onOk) {
    const url = fbUrl('crm/care/' + c.id);
    const fail = () => { alert('Không lưu được, kiểm tra mạng hoặc Firebase Rules (nhánh crm).'); loadCare(); };
    const ce = cycEnd(c);
    const stale = !!(care[c.id] && care[c.id].endDate !== ce);            // dữ liệu thuộc chu kỳ cũ (khách đã gia hạn)
    const v = Object.assign({ endDate: ce }, rounds(c));                  // bản dùng để hiện ngay
    const patch = { endDate: ce };
    let hen = '';
    if (on) {
      const now = stampTs();                                                 // ngày quá khứ: ngày đang xem + giờ phút hiện tại
      v['l' + k] = now; patch['l' + k] = now;
      v['b' + k] = me(); patch['b' + k] = me();                              // GHI TÊN người thao tác
      if (k === 3) { v.k3 = kq; patch.k3 = kq; }
      if (k === 1 && !v.l2) {                                                // chỉ tích lần 1 mới tự hẹn lần 2 sau 3 ngày (lần 2 không hẹn tiếp)
        hen = addDays(refDay(), FOLLOW_DAYS); v['d' + (k + 1)] = hen; patch['d' + (k + 1)] = hen;
      }
    } else {
      delete v['l' + k]; patch['l' + k] = null;
      delete v['b' + k]; patch['b' + k] = null;
      if (k === 3) { delete v.k3; patch.k3 = null; }
      if (k < 3) { delete v['d' + (k + 1)]; patch['d' + (k + 1)] = null; }   // bỏ tích -> huỷ việc đã hẹn
    }
    const empty = !ROUNDS.some(n => v['l' + n]);
    if (empty) delete care[c.id]; else care[c.id] = v;
    renderList();                                                            // hiện ngay, không chờ mạng

    // kiểm tra lại trên Firebase: nếu vừa có người khác ghi nhận lần này thì dừng
    const guard = fbGet('crm/care/' + c.id).then(cur => {
      cur = cur || {};
      if (k !== 3 && cur.endDate === ce && cur['l' + k] && !canEdit(cur['b' + k])) {   // lần chốt (3) không khóa
        const er = new Error('LOCK'); er.by = cur['b' + k]; throw er;
      }
    });
    const send = () => stale
      ? fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
      : fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });

    if (k === 3) {                                                           // lưu bản chụp lúc chốt để không mất khi đã nhập R199
      if (on) {
        const snap = { id: c.id, gid: c.gid, name: c.name, goi: c.goi, phone: c.phone, gmail: c.gmail, tang: c.tang,
          endDate: ce, k: kq, at: v.l3, by: v.b3, l1: v.l1, b1: v.b1, l2: v.l2, b2: v.b2 };
        fin[c.id] = snap;
        fetch(fbUrl('crm/fin/' + c.id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snap) }).catch(() => {});
      } else {
        delete fin[c.id];
        fetch(fbUrl('crm/fin/' + c.id), { method: 'DELETE' }).catch(() => {});
      }
    }
    if (on && k < 3) note(`${c.name}: HOÀN THÀNH lần ${k}. Đã sao chép tin nhắn gửi khách. ${k === 2 ? 'Dòng vẫn giữ ở "Chưa hoàn thành", chọn GIA HẠN MỚI / HỦY ĐĂNG KÍ ở cột TRẠNG THÁI khi có kết quả' : 'Tự quay lại "Chưa hoàn thành" vào ' + vn(hen) + ' để gửi lần 2'}`, 'success');

    return guard.then(() => { const pr = send(); if (on && onOk) onOk(); return pr; })
      .then(r => { if (!r.ok) throw 0; })
      .catch(er => {
        if (er && er.message === 'LOCK') { note(`Lần ${k} vừa được ${er.by} ghi nhận, bạn không thể sửa`, 'error'); loadCare(); }
        else fail();
      });
  }

  // Đóng CRM -> mở R199 (chế độ GIA HẠN / HỦY) -> điền sẵn thông tin, chờ nhân viên bấm "NHẬP DỮ LIỆU BẢNG"
  function openR199(c, kq) {
    if (typeof R199kModule === 'undefined') return note('Không tìm thấy module R199', 'error');
    root.classList.remove('open');                                    // gập sổ CRM lại
    const pg = $('p-g'), g = $('btn-g');
    if (g && !(pg && pg.classList.contains('active'))) { skipPop = true; g.click(); skipPop = false; }   // sang trang R199
    setTimeout(() => {
      R199kModule.endHuy = cycEnd(c) ? { gid: String(c.gid).toUpperCase(), end: vn(cycEnd(c)) } : null;   // để R199 giữ nguyên ngày kết thúc khi HỦY
      R199kModule.setMode('RENEW');                                   // setMode xóa ô GID -> phải điền SAU
      const set = (id, val) => { const e = $(id); if (e) e.value = val; };
      set('r-gid', c.gid); set('r-name', c.name); set('r-gmail', c.gmail || '');
      const promo = $('r-promo'); if (promo) promo.checked = false;
      set('r-start', today());
      const goi = $('r-goi');
      if (goi) {
        const want = kq === 'CANCEL' ? 'HẾT HẠN' : (c.cancelled ? '' : c.goi);   // hủy -> HỦY ĐĂNG KÝ; gia hạn -> gợi ý gói cũ (khách đã hủy thì để trống)
        goi.value = Array.from(goi.options).some(o => o.value === want) ? want : '';
        goi.dispatchEvent(new Event('change'));                       // để R199 tự tính ngày kết thúc + tiền + khung bên phải
      }
      note(kq === 'CANCEL'
        ? `Đã điền sẵn HỦY ĐĂNG KÍ cho ${c.name}. Kiểm tra rồi bấm NHẬP DỮ LIỆU BẢNG`
        : `Đã điền sẵn GIA HẠN MỚI cho ${c.name}. Chọn lại gói nếu cần rồi bấm NHẬP DỮ LIỆU BẢNG`, 'success');
    }, 80);
  }

  function loadCare() {
    return fbGet('crm/care').then(v => {
      care = v || {};
      Object.keys(care).forEach(id => { const x = care[id]; if (x && x.done && !x.l1) x.l1 = x.doneAt || Date.now(); });   // dữ liệu bản cũ = lần 1
      Object.keys(care).forEach(id => {                      // thiếu ngày hẹn -> hẹn sau 3 ngày kể từ lần tích trước
        const x = care[id]; if (!x) return;
        [2].forEach(n => {
          if (x['l' + (n - 1)] && !x['l' + n] && !x['d' + n]) x['d' + n] = addDays(ymd(new Date(x['l' + (n - 1)])), FOLLOW_DAYS);
        });
      });
      refreshView();
    }).catch(() => {});
  }
  function loadFin() {
    return fbGet('crm/fin').then(v => { fin = v || {}; refreshView(); }).catch(() => {});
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
    injectMobileFix();
    buildRoot();

    let btn = $('crm-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'crm-btn'; btn.className = 'crm-float'; btn.textContent = 'CRM';
      document.body.appendChild(btn);
    }
    fitBubble(btn);        // mobile: ô vuông trắng (style inline !important)
    ensureIcon(btn);       // luôn có icon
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
      if (!mq.matches || skipPop) return;
      const show = !btn.classList.contains('pop');
      closePop();
      if (show) { btn.classList.add('pop'); popTimer = setTimeout(closePop, 5000); }
    });
    document.addEventListener('click', e => {
      if (!btn.classList.contains('pop')) return;
      if (e.target.closest('#btn-g') || e.target.closest('#crm-btn')) return;
      closePop();
    });

    loadCare(); loadFin(); loadCus();
    watch('crm/care', loadCare);
    watch('crm/fin', loadFin);
    watch(CFG.path, loadCus);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();