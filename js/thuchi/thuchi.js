// js/thuchi/thuchi.js - FULL MODULE FIREBASE COMPLETE (SIÊU TIẾT KIỆM DÒNG)
const ThuChiModule = {
    FB_URL: FirebaseConfig.URL, FB_KEY: FirebaseConfig.KEY,
    md: 'THU',
    mode: 'RENEW', 
    searchId: 0,
    isAutofilling: false,
     totalOrders: 0, totalRevenue: 0, totalExpense: 0, isSyncing: false, isLoadingData: false, duLieuGiaoDichHomNay: [],
    oT: ['NHẠC LẺ', 'PACK NHẠC 199K', 'DOANH THU KHÁC'], oC: ['THANH TOÁN LƯƠNG', 'CHI PHÍ VẬN HÀNH'],

    // GỢI Ý DÙNG CHUNG: gắn danh sách chọn nhanh vào 1 ô nhập (id ô + hàm trả về danh sách [giá trị, nhãn])
    goiY(id, layDS) {
        const inp = document.getElementById(id); if (!inp) return;
        let box = document.getElementById(id + '-goi-y');
        if (!box) {
            box = document.createElement('div'); box.id = id + '-goi-y'; inp.parentElement.appendChild(box);
            ['focus', 'click', 'input'].forEach(ev => inp.addEventListener(ev, () => this.goiY(id, layDS)));
            inp.addEventListener('blur', () => setTimeout(() => { box.style.display = 'none'; }, 150));
        }
        const ds = layDS();
        if (!ds.length || document.activeElement !== inp || inp.value.trim()) { box.style.display = 'none'; return; }
        box.innerHTML = ds.map(([v, t]) => `<div class="goi-y-item" data-v="${v}">${t}</div>`).join('');
        box.querySelectorAll('.goi-y-item').forEach(d => {
            d.onmousedown = e => e.preventDefault();   // giữ con trỏ ở ô số tiền
            d.onclick = e => {                          // chạm xong mới đóng gợi ý
                e.preventDefault();
                e.stopPropagation();
                inp.value = d.dataset.v;
                box.style.display = 'none';
            };
        });
        box.style.display = 'block';
    },

    hienGoiYTien() {
        this.goiY('st', () => this.md === 'THU' && document.getElementById('lgd')?.value === 'NHẠC LẺ'
            ? [100000, 200000, 300000].map(v => [v, v.toLocaleString('vi-VN') + 'đ']) : []);
    },

    hienGoiYKhach() { this.goiY('kh', () => ['Không Tên', 'Offline'].map(v => [v, v])); },

    // ================= CHỈNH SỬA HÓA ĐƠN (chỉ MASTER / MANAGER) =================
    dangSua: null, dangLuu: false,

    coQuyenSua() { return ['MASTER', 'MANAGER'].includes((localStorage.getItem('loggedRole') || '').trim().toUpperCase()); },

    urlDon(hd) { return `${this.FB_URL.replace(/\/$/, '')}/thuchi/${hd}.json${this.FB_KEY ? '?auth=' + this.FB_KEY : ''}`; },

    urlR199(path) { return `${this.FB_URL.replace(/\/$/, '')}/r199k_members/${path}.json${this.FB_KEY ? '?auth=' + this.FB_KEY : ''}`; },

    // Tên / SĐT: mọi lần gia hạn của khách. Số tiền: chỉ hóa đơn đang sửa
    async dongBoR199(gid, hd, name, phone, tien) {
        const r = await fetch(this.urlR199(gid)); if (!r.ok) throw new Error(r.status);
        const ds = await r.json(); if (!ds) return;
        const capNhat = {};
        Object.keys(ds).filter(k => ds[k] && ds[k].hoaDon).forEach(k => { capNhat[`${k}/name`] = name; capNhat[`${k}/phone`] = phone; });
        if (ds[hd]) capNhat[`${hd}/tien`] = String(tien);
        const p = await fetch(this.urlR199(gid), { method: 'PATCH', body: JSON.stringify(capNhat) });
        if (!p.ok) throw new Error(p.status);
    },

    async batDauSua(hd) {
        if (!this.coQuyenSua()) return NotiModule.show("Từ chối quyền sửa!", "error");
        if (this.dangLuu) return;
        let don;
        try { const r = await fetch(this.urlDon(hd)); if (!r.ok) throw new Error(r.status); don = await r.json(); }
        catch (e) { console.error(e); return NotiModule.show("Không tải được hóa đơn!", "error"); }
        if (!don) return NotiModule.show("Hóa đơn chưa đồng bộ hoặc đã bị xóa!", "error");
        document.getElementById('btn-t')?.click();

        const $ = id => document.getElementById(id);
        this.sm(['THU TIỀN', 'THU'].includes(don.mode) ? 'THU' : 'CHI');   // đổi tab (tự thoát lượt sửa cũ)
        this.dangSua = don;
        // Đơn R199: lấy SĐT từ hồ sơ thành viên
        let tv = null;
        if (don.loaiGd === 'R199' && don.gid) {
            try { tv = await (await fetch(this.urlR199(`${don.gid}/${hd}`))).json(); } catch (e) { console.warn(e); }
            if (this.dangSua !== don) return;
        }
        const bo = v => v === '-' ? '' : (v || '');
        $('kh').value = bo(don.khachHang);
        if ($('kh-phone')) $('kh-phone').value = don.phone || '';
        $('gc').value = bo(don.ghiChu);
        if (![...$('lgd').options].some(o => o.value === don.loaiGd)) $('lgd').add(new Option(don.loaiGd, don.loaiGd));
        $('lgd').value = don.loaiGd;
        $('st').value = don.soTien;
        // Đơn R199: gói và loại giao dịch giữ nguyên (đổi gói/ngày ở trang R199)
        if (don.loaiGd === 'R199') {
            if ($('kh-phone')) $('kh-phone').value = don.phone || tv?.phone || '';
            $('gc').readOnly = true;
            $('lgd').disabled = true;
        }

        const btn = $('btn-add-data');
        btn.disabled = false; btn.innerText = 'LƯU CHỈNH SỬA';
        const huy = document.createElement('button');
        huy.type = 'button'; huy.id = 'btn-huy-sua-tc'; huy.className = 'ds-cancel'; huy.textContent = '✕ Hủy';
        huy.onclick = () => { this.thoatSua(); this.sm('THU'); };
        btn.before(huy);
        btn.parentElement.classList.add('dang-sua');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    thoatSua() {
        if (!this.dangSua) return;
        this.dangSua = null;
        const gc = document.getElementById('gc'), lgdSel = document.getElementById('lgd');
        if (gc) gc.readOnly = false;
        if (lgdSel) lgdSel.disabled = false;
        const huy = document.getElementById('btn-huy-sua-tc');
        huy?.parentElement.classList.remove('dang-sua'); huy?.remove();
        ['kh', 'kh-phone', 'gc', 'st'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        this.giaiPhongNutBamLoi();
    },

    async luuSua() {
        if (this.dangLuu) return;
        const val = id => document.getElementById(id)?.value?.trim() || '';
        const don = this.dangSua, kh = val('kh'), phone = val('kh-phone'), lgd = val('lgd'), st = Number(val('st'));
        if (!this.coQuyenSua()) return NotiModule.show("Từ chối quyền sửa!", "error");
        if (!kh) return NotiModule.show("Vui lòng nhập Tên Khách Hàng!", "error");
        if (phone && !/^0\d{9}$/.test(phone)) return NotiModule.show("Số điện thoại phải gồm 10 số, bắt đầu bằng 0!", "error");
        if (!lgd) return NotiModule.show("Vui lòng chọn Loại Giao Dịch!", "error");
        if (!(st > 0)) return NotiModule.show("Vui lòng nhập số tiền hợp lệ lớn hơn 0!", "error");

        const btn = document.getElementById('btn-add-data');
        this.dangLuu = true; btn.disabled = true; btn.innerText = 'ĐANG LƯU...';
        try {
            const kiemTra = await fetch(this.urlDon(don.hoaDon));
            if (!kiemTra.ok || !await kiemTra.json()) throw new Error('Hóa đơn không còn');
            const r = await fetch(this.urlDon(don.hoaDon), { method: 'PATCH', body: JSON.stringify({
                khachHang: kh, phone, ghiChu: val('gc') || '-', loaiGd: lgd, soTien: st,
                nguoiSua: (localStorage.getItem('loggedUser') || '').trim().toUpperCase(),
                thoiGianSua: new Date().toLocaleString('vi-VN')
            }) });
            if (!r.ok) throw new Error(r.status);
            if (don.loaiGd === 'R199' && don.gid) await this.dongBoR199(don.gid, don.hoaDon, kh, phone, st);
            NotiModule.show(`Đã cập nhật đơn ${don.hoaDon}!`, "success");
            this.dangLuu = false;
            this.thoatSua(); this.sm('THU');
            this.isLoadingData = false; this.taiHoatDongHomNay();
        } catch (e) {
            console.error("Lỗi sửa:", e);
            NotiModule.show("Lưu thất bại, vui lòng thử lại!", "error");
            btn.innerText = 'LƯU CHỈNH SỬA';
        } finally { this.dangLuu = false; btn.disabled = false; }
    },

    init() { 
        this.iId(); 
        this.initLgdRong(); 
        this.hienGoiYKhach();

        // Ô số điện thoại: chỉ cho nhập số, tối đa 10
        document.getElementById('kh-phone')?.addEventListener('input', e => {
            e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
        });

        // TỰ ĐỘNG ĐIỀN SỐ TIỀN PACK NHẠC 199K + HIỆN GỢI Ý NHẠC LẺ
        const selectLGD = document.getElementById('lgd');
        if (selectLGD) {
            selectLGD.addEventListener('change', () => {
                if (selectLGD.value === 'PACK NHẠC 199K') {
                    const inputST = document.getElementById('st');
                    if (inputST) inputST.value = 199000;
                }
                this.hienGoiYTien();
            });
        }

        this.taiHoatDongHomNay(); 

        // TÌM HÓA ĐƠN (Enter hoặc rời ô nhập)
        const inputIdBox = document.getElementById('gid-thuchi');
        if (inputIdBox) {
            inputIdBox.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.timHoaDon(); } });
            inputIdBox.addEventListener('change', () => this.timHoaDon());
        }

        setInterval(() => this.processQueue(), 5000); 
    },

    iId() { 
        const el = document.getElementById('gid-thuchi'); 
        if (el) {
            el.value = "";
            el.placeholder = "Nhập mã hóa đơn để tìm...";
        }
    },

    async timHoaDon() {
        const el = document.getElementById('gid-thuchi'); if (!el) return;
        const ma = el.value.trim().toUpperCase(); if (!ma) return;

        // 1. Tìm trong dữ liệu đã tải (khớp một phần mã)
        let found = this.duLieuGiaoDichHomNay.find(i => (i.hoaDon || '').toUpperCase().includes(ma));

        // 2. Không có thì tìm chính xác trên Firebase
        if (!found) {
            try {
                const cleanUrl = this.FB_URL.replace(/\/$/, '');
                const r = await fetch(`${cleanUrl}/thuchi/${encodeURIComponent(ma)}.json${this.FB_KEY ? '?auth=' + this.FB_KEY : ''}`);
                if (r.ok) found = await r.json();
            } catch (e) { console.warn("Lỗi tìm hóa đơn:", e); }
        }

        if (!found) return NotiModule.show(`Không tìm thấy hóa đơn "${ma}"`, "error");
        el.value = "";
        moChiTietHoaDon(found.hoaDon);
    },

    thayDoiBoLocThoiGian() { this.taiHoatDongHomNay(); },

    taoHoaDon() { 
        return IdHoaDonModule.sinhMaDuyNhat(); 
    },

    initLgdRong() {
        const sel = document.getElementById('lgd'); if (!sel) return; sel.innerHTML = ''; 
        const opt = new Option('Chọn loại giao dịch', ''); opt.disabled = opt.selected = opt.hidden = true; sel.add(opt);
        this.oT.forEach(o => sel.add(new Option(o, o))); sel.value = '';
        this.hienGoiYTien();
    },

    sm(m) {
        this.thoatSua();
        this.md = m; const bT = document.getElementById('s-thu'), bC = document.getElementById('s-chi'), sel = document.getElementById('lgd');
        if (bT && bC) bT.className = bC.className = 'seg-btn'; if (!sel) return; sel.innerHTML = ''; 
        const opt = new Option('Chọn loại giao dịch', ''); opt.disabled = opt.selected = opt.hidden = true; sel.add(opt);
        m === 'THU' ? (bT?.classList.add('active', 'thu'), this.oT.forEach(o => sel.add(new Option(o, o)))) : (bC?.classList.add('active', 'chi'), this.oC.forEach(o => sel.add(new Option(o, o))));
        sel.value = '';
        this.hienGoiYTien();
    },

    subData() {
        if (document.getElementById('filter-date-range')?.value !== 'yesterday' && typeof G199kModule !== 'undefined' && typeof G199kModule.rRow === 'function') G199kModule.rRow(hoaDon, kh, gc, lgd, numSt, this.md, admin);
        const btnAdd = document.getElementById('btn-add-data'); if (btnAdd && btnAdd.disabled) return;
        if (this.dangSua) return this.luuSua();
        const khRaw = document.getElementById('kh')?.value?.trim() || "";
        const phone = document.getElementById('kh-phone')?.value?.trim() || "";
        const kh = khRaw || "-", gc = document.getElementById('gc')?.value?.trim() || "-", lgd = document.getElementById('lgd')?.value, st = document.getElementById('st')?.value;

        // BẮT BUỘC NHẬP TÊN KHÁCH HÀNG
        if (!khRaw || khRaw === "-") {
            document.getElementById('kh')?.focus();
            return NotiModule.show("Vui lòng nhập Tên Khách Hàng!", "error");
        }
        // SĐT không bắt buộc, nhưng đã nhập thì phải đúng
        if (phone && !/^0\d{9}$/.test(phone)) {
            document.getElementById('kh-phone')?.focus();
            return NotiModule.show("Số điện thoại phải gồm 10 số, bắt đầu bằng 0!", "error");
        }
        if (!lgd || lgd === "Chọn loại giao dịch") return NotiModule.show("Vui lòng chọn Loại Giao Dịch cụ thể!", "error");
        if (!st || isNaN(st) || Number(st) <= 0) return NotiModule.show("Vui lòng nhập số tiền hợp lệ lớn hơn 0!", "error");
        if (btnAdd) { btnAdd.disabled = true; btnAdd.innerText = "ĐANG LƯU..."; btnAdd.style.background = "#9ca3af"; }

        const numSt = Number(st), hoaDon = this.taoHoaDon();
        const admin = (localStorage.getItem('loggedUser') || (typeof UserModule !== 'undefined' && UserModule.uName) || "ADMIN").trim().toUpperCase();

        if (typeof G199kModule !== 'undefined' && typeof G199kModule.rRow === 'function') G199kModule.rRow(hoaDon, kh, gc, lgd, numSt, this.md, admin);
        NotiModule.show(`Đã lưu đơn ${hoaDon}! Đang đồng bộ...`, "success");

        // Xóa trống các ô nhập liệu sau khi lưu (ô tìm hóa đơn giữ nguyên)
        ['kh', 'kh-phone', 'gc', 'st'].forEach(id => { if(document.getElementById(id)) document.getElementById(id).value = ""; });

        let queue = JSON.parse(localStorage.getItem('thuchi_queue')) || []; const bY = new Date();
        const thoiGianTao = bY.toLocaleDateString('vi-VN') + ' ' + bY.toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'});
        const ngayGiaoDich = bY.getFullYear() + '-' + String(bY.getMonth() + 1).padStart(2, '0') + '-' + String(bY.getDate()).padStart(2, '0');

        queue.push({ hoaDon, khachHang: kh, phone, ghiChu: gc, loaiGd: lgd, soTien: numSt, mode: this.md === 'THU' ? 'THU TIỀN' : 'CHI TIỀN', adminName: admin, thoiGian: thoiGianTao, ngayGiaoDich });
        localStorage.setItem('thuchi_queue', JSON.stringify(queue)); this.initLgdRong(); this.processQueue();
    },

    processQueue() {
        if (this.isSyncing) return; let queue = JSON.parse(localStorage.getItem('thuchi_queue')) || []; 
        if (queue.length === 0) { this.giaiPhongNutBamLoi(); return; }
        this.isSyncing = true; const currentItem = queue[0];
        const cleanUrl = this.FB_URL.replace(/\/$/, '');
        const url = `${cleanUrl}/thuchi/${currentItem.hoaDon}.json${this.FB_KEY ? '?auth='+this.FB_KEY : ''}`;

        fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(currentItem) })
        .then(r => r.ok ? r.json() : Promise.reject()).then(res => {
            if (res) {
                let uQ = JSON.parse(localStorage.getItem('thuchi_queue')) || []; uQ.shift(); localStorage.setItem('thuchi_queue', JSON.stringify(uQ)); 
 this.giaiPhongNutBamLoi();
if (document.getElementById('filter-date-range')?.value !== 'yesterday') {
    this.totalOrders++;
    currentItem.mode === 'THU TIỀN' ? (this.totalRevenue += Number(currentItem.soTien || 0)) : (this.totalExpense += Number(currentItem.soTien || 0));
    this.uSt(); this.duLieuGiaoDichHomNay.push(currentItem); this.capNhatKhoiDoiSoat(this.duLieuGiaoDichHomNay);
}
this.isSyncing = false;
            } else { this.giaiPhongNutBamLoi(); }
        })
        .catch(err => { console.warn(`Đơn ${currentItem.hoaDon} chờ mạng.`, err); this.giaiPhongNutBamLoi(); })
        .finally(() => { this.isSyncing = false; let cQ = JSON.parse(localStorage.getItem('thuchi_queue')) || []; if (cQ.length > 0) setTimeout(() => this.processQueue(), 500); });
    },

    giaiPhongNutBamLoi() { const b = document.getElementById('btn-add-data'); if (b && !this.dangLuu) { b.disabled = false; b.innerText = this.dangSua ? "LƯU CHỈNH SỬA" : "NHẬP DỮ LIỆU"; b.style.background = ""; } },

    taiHoatDongHomNay() {
        if (this.isLoadingData) { console.warn("Safari đang đợi..."); this.isLoadingData = false; } this.isLoadingData = true;
        this.totalOrders = this.totalRevenue = this.totalExpense = 0; this.duLieuGiaoDichHomNay = []; this.uSt(); this.capNhatKhoiDoiSoat([]);
        let admin = (localStorage.getItem('loggedUser') || '').trim().toUpperCase(), role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        const rSelect = document.getElementById('filter-date-range'), range = rSelect ? rSelect.value : 'today';

        // Ẩn/hiện ô chọn khoảng ngày
        const customBox = document.getElementById('custom-date-range');
        if (customBox) customBox.style.display = (range === 'custom') ? 'flex' : 'none';
        const fromVal = (document.getElementById('filter-date-from') || {}).value || ''; // YYYY-MM-DD
        const toVal   = (document.getElementById('filter-date-to') || {}).value || '';

        if (typeof G199kModule !== 'undefined' && document.getElementById('bảng-giao-dịch')) document.getElementById('bảng-giao-dịch').innerHTML = '';

        const cleanUrl = this.FB_URL.replace(/\/$/, '');
        fetch(`${cleanUrl}/thuchi.json?_nocache=${Date.now()}${this.FB_KEY ? '&auth='+this.FB_KEY : ''}`)
        .then(r => r.ok ? r.json() : Promise.reject()).then(res => {
            if (!res) return; let raw = Object.values(res);
            
            // Tạo đối tượng ngày hiện tại và đặt về 00:00:00 để tránh lệch múi giờ
            const hN = new Date(); hN.setHours(0, 0, 0, 0); 
            const cN = hN.getFullYear() + '-' + String(hN.getMonth() + 1).padStart(2, '0') + '-' + String(hN.getDate()).padStart(2, '0');
            
if (range === 'today') {
    raw = raw.filter(i => i.ngayGiaoDich === cN);
} else if (range === 'yesterday') {
    const q = new Date(hN);
    q.setDate(q.getDate() - 1); // tự lùi đúng cả khi qua tháng, qua năm
    const cQ = q.getFullYear() + '-' + String(q.getMonth() + 1).padStart(2, '0') + '-' + String(q.getDate()).padStart(2, '0');
    raw = raw.filter(i => i.ngayGiaoDich === cQ);
} else if (range === '30days') {
                // Tạo mốc 30 ngày trước tại thời điểm 00:00:00
                const mốc = new Date(hN); 
                mốc.setDate(hN.getDate() - 30);
                
                raw = raw.filter(i => {
                    if (!i.ngayGiaoDich) return false;
                    // Chuyển chuỗi YYYY-MM-DD thành Date object dạng Local Time thay vì UTC
                    const [y, m, d] = i.ngayGiaoDich.split('-').map(Number);
                    const ngayGiaodichObj = new Date(y, m - 1, d);
                    
                    // Bao gồm cả ngày mốc (30 ngày trước) và ngày hôm nay
                    return ngayGiaodichObj >= mốc && ngayGiaodichObj <= hN;
                });
            } else if (range === 'custom') {
                // YYYY-MM-DD so sánh chuỗi trực tiếp được, không lo lệch múi giờ
                raw = raw.filter(i => {
                    if (!i.ngayGiaoDich) return false;
                    if (fromVal && i.ngayGiaoDich < fromVal) return false;
                    if (toVal && i.ngayGiaoDich > toVal) return false;
                    return true;
                });
            }
            // range === 'all' => không lọc, lấy toàn bộ

            this.duLieuGiaoDichHomNay = raw; this.totalOrders = this.totalRevenue = this.totalExpense = 0;
            raw.forEach(i => {
                if (role !== 'MASTER' && (i.adminName || '').trim().toUpperCase() !== admin) return; this.totalOrders++; 
                const m = ['THU TIỀN', 'THU'].includes(i.mode) ? 'THU' : 'CHI';
                m === 'THU' ? this.totalRevenue += Number(i.soTien || 0) : this.totalExpense += Number(i.soTien || 0);
                if (typeof G199kModule !== 'undefined' && typeof G199kModule.rRow === 'function') G199kModule.rRow(i.hoaDon, i.khachHang, i.ghiChu, i.loaiGd, i.soTien, m, admin);
            });
            this.capNhatKhoiDoiSoat(raw); this.uSt();
        }).catch(err => console.error("Lỗi tải:", err)).finally(() => this.isLoadingData = false);
    },

    saoChepMa(maHD) {
        const xong = () => NotiModule.show(`Đã sao chép: ${maHD}`, 'success');
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(maHD).then(xong).catch(() => NotiModule.show('Không sao chép được!', 'error'));
        } else {
            // Dự phòng khi clipboard API bị chặn
            const t = document.createElement('textarea');
            t.value = maHD; document.body.appendChild(t); t.select();
            document.execCommand('copy'); t.remove(); xong();
        }
    },

    capNhatKhoiDoiSoat(arr) {
        const box = document.getElementById('mini-rows'); if (!box) return;
        let admin = (localStorage.getItem('loggedUser') || '').trim().toUpperCase(), role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        const filtered = arr.filter(i => role === 'MASTER' || (i.adminName || '').trim().toUpperCase() === admin);
        
        // 🌟 SẮP XẾP: Giờ muộn nhất luôn lên đầu bảng (Lựa chọn nào cũng thế)
        filtered.sort((a, b) => {
            const quyDoiThoiGian = (str) => {
                if (!str || str.trim() === "") return 0;
                const parts = str.split(' ');
                const datePart = parts[0]; if (!datePart) return 0;
                const timePart = parts[1] || "00:00";
                
                const dArr = datePart.split('/');
                const tArr = timePart.split(':');
                
                const d = parseInt(dArr[0], 10) || 1;
                const m = parseInt(dArr[1], 10) || 1;
                const y = parseInt(dArr[2], 10) || 2026;
                const h = parseInt(tArr[0], 10) || 0;
                const i = parseInt(tArr[1], 10) || 0;
                
                return new Date(y, m - 1, d, h, i).getTime();
            };
            return quyDoiThoiGian(b.thoiGian) - quyDoiThoiGian(a.thoiGian);
        });

        box.innerHTML = filtered.map(i => {
            const isThu = ['THU TIỀN', 'THU'].includes(i.mode), t = (i.thoiGian && i.thoiGian.trim() !== "") ? i.thoiGian : "--/-- --:--";
            
            // Ví dụ: "HD-2WTLZL019-THUCHI" -> "HD-THUCHI"
            let maHienThi = i.hoaDon;
            if (maHienThi && maHienThi.startsWith("HD-")) {
                const parts = maHienThi.split('-');
                if (parts.length >= 3) {
                    maHienThi = `${parts[0]}-${parts[2]}`; // Ghép chữ HD và Loại đơn lại với nhau
                }
            }

            return `<div class="ds-item" onclick="moChiTietHoaDon('${i.hoaDon}')">
    <div class="ds-info">
        <a href="javascript:void(0);" class="ds-link" title="Click để sao chép"
           onclick="event.stopPropagation(); ThuChiModule.saoChepMa('${i.hoaDon}')">${maHienThi}</a>
        <span class="ds-time">${t}</span>
    </div>
    <span class="ds-amount ${isThu ? 'thu' : 'chi'}">${isThu ? '+' : '-'}${Number(i.soTien || 0).toLocaleString('vi-VN')}đ</span>
</div>`;
        }).join('') || '<div class="ds-empty">Chưa có dữ liệu.</div>';
    },

    uSt() {
        if(document.getElementById('stat-total-orders')) document.getElementById('stat-total-orders').innerText = this.totalOrders;
        if(document.getElementById('stat-total-revenue')) document.getElementById('stat-total-revenue').innerText = this.totalRevenue.toLocaleString('vi-VN') + 'đ';
        if(document.getElementById('stat-total-expense')) document.getElementById('stat-total-expense').innerText = this.totalExpense.toLocaleString('vi-VN') + 'đ';
    }
};
ThuChiModule.init();