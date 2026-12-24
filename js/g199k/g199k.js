const R199kModule = {
    FB_URL: FirebaseConfig.URL,
    FB_KEY: FirebaseConfig.KEY,
    mode: 'NEW', searchId: 0, isSubmitting: false, isAutofilling: false, isSubmittingMembers: false, currentGhiChu: "",

    // Số tháng tặng thêm khi tick "Ưu đãi" (1 THÁNG +1, 3 THÁNG +2)
    thangTang: 0,
    giuKhach: null,   // { gid, ten } mang từ tab GIA HẠN sang
    UU_DAI: { '1 THÁNG': 1, '3 THÁNG': 2 },

    init: function() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('r-start').value = today;

        this.tựĐộngSinhGid();
        this.tínhNgàyKếtThúc();

        document.getElementById('r-name').addEventListener('input', () => {
            if (this.mode === 'NEW') {
                this.tựĐộngSinhGid();
            } else {
                tựĐộngTìmKiếmKháchHàng(this, 'NAME');
            }
            this.capNhatKhungChamSocKhachHang();
        });

        // Đổi gói / đổi ngày bắt đầu / tick ưu đãi -> tính lại ngày kết thúc
        document.getElementById('r-goi').addEventListener('change', () => this.tínhNgàyKếtThúc());
        document.getElementById('r-start').addEventListener('change', () => this.tínhNgàyKếtThúc());
        const promo = document.getElementById('r-promo');
        if (promo) promo.addEventListener('change', () => this.tínhNgàyKếtThúc());

        document.getElementById('r-s-new').addEventListener('click', () => {
            if (this.mode !== 'NEW') this.setMode('NEW');
        });
        document.getElementById('r-s-renew').addEventListener('click', () => this.setMode('RENEW'));

document.getElementById('r-gid').addEventListener('input', (e) => {
    // Xóa hết GID ở tab GIA HẠN -> trả form và danh sách về ban đầu
    if (this.mode === 'RENEW' && !e.target.value.trim()) {
        this.khoiPhucBanDau();
        return;
    }
    tựĐộngTìmKiếmKháchHàng(this, 'GID');
    this.capNhatKhungChamSocKhachHang();
});

        document.getElementById('btn-add-r199k').addEventListener('click', () => this.submitR199k());

        this.dangKySuKienCopy();

        if (document.getElementById('opt-cancel')) {
            document.getElementById('opt-cancel').style.display = 'none';
        }

        // Chặn trình duyệt tự điền chữ admin vào ô Gmail
        setTimeout(() => {
            const inputGmail = document.getElementById('r-gmail');
            if (inputGmail) inputGmail.value = "";
        }, 200);

        document.getElementById('r-phone').addEventListener('input', e => {
            e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
            this.tựĐộngSinhGid();
            this.capNhatKhungChamSocKhachHang();
        });

        this.setMode('NEW');
    },

    setMode: function(action) {
        // Từ GIA HẠN sang ĐĂNG KÝ MỚI: nhớ lại GID + tên khách
        if (action === 'NEW' && this.mode === 'RENEW') {
            const gid = document.getElementById('r-gid').value.trim().toUpperCase();
            const ten = document.getElementById('r-name').value.trim().toLowerCase();
            this.giuKhach = (/^G\d{13,}$/.test(gid) && ten) ? { gid, ten } : null;
        }

        this.mode = action;
        const bNew = document.getElementById('r-s-new');
        const bRenew = document.getElementById('r-s-renew');
        const inputGid = document.getElementById('r-gid');
        const optCancel = document.getElementById('opt-cancel');
        const selectGoi = document.getElementById('r-goi');

        const cskhGroup = document.getElementById('cskh-group');
        const memberListGroup = document.getElementById('member-list-group');
        const iconKinhLupR199k = inputGid?.parentElement?.querySelector('.r-gid-icon-emoji');

        bNew.className = bRenew.className = 'seg-btn';

        if (action === 'NEW') {
            bNew.classList.add('active', 'thu');
            inputGid.readOnly = true;
            inputGid.value = "TỰ ĐỘNG SINH";
            inputGid.placeholder = "";

            if (iconKinhLupR199k) iconKinhLupR199k.style.setProperty('display', 'none', 'important');

            const inputGmail = document.getElementById('r-gmail');
            if (inputGmail) inputGmail.value = "";
            document.getElementById('r-phone').value = "";

            if (cskhGroup) cskhGroup.classList.remove('d-none');
            if (memberListGroup) memberListGroup.classList.add('d-none');

            if (optCancel) optCancel.style.display = 'none';
            if (selectGoi.value === 'HẾT HẠN') selectGoi.value = '1 THÁNG';
            this.tựĐộngSinhGid();
        } else {
            bRenew.classList.add('active', 'chi');
            inputGid.value = "";
            inputGid.placeholder = "Nhập mã GID để tìm...";
            inputGid.readOnly = false;

            if (iconKinhLupR199k) iconKinhLupR199k.style.setProperty('display', 'flex', 'important');

            if (cskhGroup) cskhGroup.classList.add('d-none');
            if (memberListGroup) memberListGroup.classList.remove('d-none');

            if (optCancel) optCancel.style.display = 'block';

            this.taiDanhSachThanhVienTheoUser();

            if (typeof renderEmojis === 'function') renderEmojis();
        }
        this.tínhNgàyKếtThúc();
    },

    tựĐộngSinhGid: function () {
        if (this.mode !== "NEW") return;

        const name = document.getElementById("r-name").value.trim();
        const phone = document.getElementById("r-phone").value.trim();
        const inputGid = document.getElementById("r-gid");

        // Chỉ khi xóa hết cả tên và SĐT mới bỏ GID
        if (!name && !phone) {
            inputGid.value = "TỰ ĐỘNG SINH";
            return;
        }

        // Đúng tên khách đang giữ thì dùng lại GID cũ
        if (this.giuKhach && this.giuKhach.ten === name.toLowerCase()) {
            inputGid.value = this.giuKhach.gid;
            return;
        }

        // Đã có GID thì giữ nguyên.
        // Ngoại lệ: đang mang GID của khách cũ mà gõ sang tên khác thì phải cấp GID mới
        const daCoGid = /^G\d{13,}$/.test(inputGid.value);
        const laGidKhachCu = this.giuKhach && inputGid.value === this.giuKhach.gid;
        if (daCoGid && (!laGidKhachCu || !name)) return;

        // G + 13 số timestamp + 3 số ngẫu nhiên (chống trùng)
        const rand = Math.floor(Math.random() * 1000).toString().padStart(3, "0");
        inputGid.value = `G${Date.now()}${rand}`;
    },

    capNhatDanhSachTimKiem: function(found) {
        if (!found) return;

        const container = document.getElementById('r199k-member-container');
        if (!container) return;

        const gid = String(found.gid || '').trim().toUpperCase();
        const name = String(found.name || '').trim();
        if (!gid || !name) return;

        // CHỈ HIỂN THỊ KHÁCH HÀNG VỪA TÌM KIẾM
        const members = [{ ...found, gid: gid, name: name, goi: found.goi || '' }];
        this.cachedMembers = members;

const filter = document.getElementById('filterStatus');
if (filter) {
    if (!this.locTruocKhiTim) this.locTruocKhiTim = filter.value; // nhớ bộ lọc cũ
    filter.value = 'ALL';                                          // chuyển sang Xem tất cả
}
const status = 'ALL';

        const filteredData = members.filter(item => {
            const goi = String(item.goi || '').trim();
            if (status === 'ALL') return true;
            if (status === 'REGISTERED') return goi.includes('THÁNG') || !goi.includes('HẾT HẠN');
            if (status === 'CANCELLED') return goi.includes('HẾT HẠN');
            return true;
        });

        const countSpan = document.getElementById('customerCount');
        if (countSpan) countSpan.textContent = `${filteredData.length} Thành viên`;

        container.innerHTML = '';

        if (filteredData.length === 0) {
            container.innerHTML = '<div class="member-empty-state">Không có thành viên nào phù hợp bộ lọc.</div>';
            return;
        }

        const fragment = document.createDocumentFragment();

        filteredData.forEach(item => {
            const div = document.createElement('div');
            div.className = 'member-item';
            div.dataset.gid = item.gid;

            const info = document.createElement('div');
            info.className = 'member-item-info';

            const nameEl = document.createElement('span');
            nameEl.className = 'member-item-name r-click-name';
            nameEl.style.cursor = 'pointer';
            nameEl.dataset.action = 'view-history';
            nameEl.dataset.gid = item.gid;
            nameEl.textContent = item.name;

            const gidEl = document.createElement('span');
            gidEl.className = 'member-item-gid';
            gidEl.dataset.gid = item.gid;
            gidEl.textContent = item.gid;

            const badge = document.createElement('span');
            badge.className = 'member-item-badge';
            badge.dataset.gid = item.gid;
            badge.textContent = item.goi || '';

            info.append(nameEl, gidEl);
            div.append(info, badge);
            fragment.appendChild(div);
        });

        container.appendChild(fragment);

        container.onclick = (e) => {
            const target = e.target;
            const clickGid = target.getAttribute('data-gid');
            if (!clickGid) return;

            if (target.dataset.action === 'view-history') {
                e.stopPropagation();
                if (typeof RenewalModule !== 'undefined') RenewalModule.hienThiLichSuGiaHan(clickGid);
            } else {
                const inputGid = document.getElementById('r-gid');
                if (inputGid) {
                    inputGid.value = clickGid;
                    tựĐộngTìmKiếmKháchHàng(this, 'GID');
                }
            }
        };
    },

khoiPhucBanDau: function() {
    // Xóa thông tin khách vừa tìm
    ['r-name', 'r-phone', 'r-gmail', 'r-goi', 'r-start'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    this.tínhNgàyKếtThúc(); // ngày bắt đầu về hôm nay, tiền về 0, bỏ tick ưu đãi

const filter = document.getElementById('filterStatus');
if (filter && this.locTruocKhiTim) filter.value = this.locTruocKhiTim;
this.locTruocKhiTim = null;

    // Hiện lại toàn bộ danh sách
    if (this.fullMembers && this.renderDanhSach) {
        this.cachedMembers = this.fullMembers;
        this.renderDanhSach(this.fullMembers);
    } else {
        this.taiDanhSachThanhVienTheoUser();
    }
},

    taiDanhSachThanhVienTheoUser: function() {
        const container = document.getElementById('r199k-member-container'); if (!container) return;
        const cleanUrl = this.FB_URL.replace(/\/$/, '');
        if (this.memberEventSource) this.memberEventSource.close();
        this.memberEventSource = new EventSource(`${cleanUrl}/r199k_members.json${this.FB_KEY ? '?auth='+this.FB_KEY : ''}`);

        const applyFilterData = (data) => {
            const f = document.getElementById('filterStatus'); if (!f) return data;
            return data.filter(item => { const g = (item.goi || '').trim(); return f.value === "ALL" ? true : f.value === "REGISTERED" ? (g.includes("THÁNG") || !g.includes("HẾT HẠN")) : g.includes("HẾT HẠN"); });
        };

        const renderGiaoDienSieuToc = (data) => {
            const filteredData = applyFilterData(data), fragment = document.createDocumentFragment();

            const countSpan = document.getElementById('customerCount');
            if (countSpan) countSpan.textContent = `${filteredData.length} Thành viên`;

            filteredData.forEach(item => {
                const itemDiv = document.createElement('div'); itemDiv.className = 'member-item'; itemDiv.setAttribute('data-gid', item.gid);
                itemDiv.innerHTML = `<div class="member-item-info" data-gid="${item.gid}"><span class="member-item-name r-click-name" style="cursor: pointer;" data-action="view-history" data-gid="${item.gid}">${item.name}</span><span class="member-item-gid" data-gid="${item.gid}">${item.gid}</span></div><span class="member-item-badge" data-gid="${item.gid}">${item.goi}</span>`;
                fragment.appendChild(itemDiv);
            });
            container.innerHTML = ''; if (filteredData.length === 0) { container.innerHTML = '<div class="member-empty-state">Không có thành viên nào phù hợp bộ lọc.</div>'; return; }
            container.appendChild(fragment);
            container.onclick = (e) => {
                const target = e.target, gid = target.getAttribute('data-gid'); if (!gid) return;
                if (target.getAttribute('data-action') === 'view-history') {
                    e.stopPropagation();
                    if (typeof RenewalModule !== 'undefined' && typeof RenewalModule.hienThiLichSuGiaHan === 'function')
                        RenewalModule.hienThiLichSuGiaHan(gid);
                } else {
                    const inputGid = document.getElementById('r-gid');
                    if (inputGid) {
                        inputGid.value = gid;
                        tựĐộngTìmKiếmKháchHàng(this, 'GID');
                    }
                }
            };
        };

        this.renderDanhSach = renderGiaoDienSieuToc;

        const filterElement = document.getElementById('filterStatus'); if (filterElement) filterElement.onchange = () => { if(this.cachedMembers) renderGiaoDienSieuToc(this.cachedMembers); };

        this.memberEventSource.addEventListener('put', (e) => {
            const res = JSON.parse(e.data); if (!res) return;

            if (res.path !== "/") {
                const parts = res.path.split('/').filter(Boolean);
                const targetGid = parts[0];
                const targetHd = parts[1];

                if (!targetGid) return; if (!this.rawFbMembers) this.rawFbMembers = {};

                if (res.data === null) {
                    if (targetHd && this.rawFbMembers[targetGid]) delete this.rawFbMembers[targetGid][targetHd];
                    if (!targetHd || Object.keys(this.rawFbMembers[targetGid] || {}).length === 0) delete this.rawFbMembers[targetGid];
                } else {
                    if (!this.rawFbMembers[targetGid]) this.rawFbMembers[targetGid] = {};
                    targetHd ? (this.rawFbMembers[targetGid][targetHd] = res.data) : (this.rawFbMembers[targetGid] = res.data);
                }
            } else { this.rawFbMembers = res.data || {}; }

            let allInvoices = [];
            Object.keys(this.rawFbMembers)
                .sort((a, b) => b.localeCompare(a))
                .forEach(gid => {
                    if (this.rawFbMembers[gid]) {
                        let invs = Object.values(this.rawFbMembers[gid]).filter(inv => inv && inv.gid && inv.hoaDon);
                        if (invs.length > 0) {
                            const so = s => String(s || '').split('/').reverse().join('');
                            invs.sort((a, b) => so(b.start).localeCompare(so(a.start)) || so(b.end).localeCompare(so(a.end)));
                            allInvoices.push(invs[0]);
                        }
                    }
                });

            this.cachedMembers = allInvoices;
            this.fullMembers = allInvoices;
            renderGiaoDienSieuToc(allInvoices);
        });
    },

    // ======================================================================
    // ƯU ĐÃI: bật/tắt ô tick theo gói, trả về số tháng được tặng
    //   - Chưa chọn gói / HỦY ĐĂNG KÝ  -> ô tick bị mờ, tự bỏ tick, tặng 0
    //   - 1 THÁNG + tick -> tặng 1 tháng | 3 THÁNG + tick -> tặng 2 tháng
    // ======================================================================
    capNhatUuDai: function(goi) {
        const promo = document.getElementById('r-promo');
        const promoBox = document.getElementById('promo-box');
        const promoBonus = document.getElementById('promo-bonus');

        const thangThuong = this.UU_DAI[goi] || 0;   // 0 nếu gói không được ưu đãi
        const duocUuDai = thangThuong > 0;

        if (promoBox) promoBox.classList.toggle('disabled', !duocUuDai);
        if (!duocUuDai && promo) promo.checked = false;

        this.thangTang = (promo && promo.checked) ? thangThuong : 0;
        if (promoBonus) promoBonus.textContent = this.thangTang ? `+${this.thangTang} tháng` : '';

        return this.thangTang;
    },

    tínhNgàyKếtThúc: function() {
        let ngàyBắtĐầuValue = document.getElementById('r-start').value;
        const gói = document.getElementById('r-goi').value;
        const inputEnd = document.getElementById('r-end');
        const inputTien = document.getElementById('r-tien');

        // Cập nhật ô ưu đãi trước (xử lý luôn trường hợp chưa chọn gói)
        const thangTang = this.capNhatUuDai(gói);

        // Ép ngày bắt đầu không nhỏ hơn hôm nay
        const realTime = new Date();
        const realY = realTime.getFullYear();
        const realM = String(realTime.getMonth() + 1).padStart(2, '0');
        const realD = String(realTime.getDate()).padStart(2, '0');
        const chuoiNgayThucTe = `${realY}-${realM}-${realD}`;

        if (!ngàyBắtĐầuValue || ngàyBắtĐầuValue.trim() === "" || ngàyBắtĐầuValue < chuoiNgayThucTe) {
            document.getElementById('r-start').value = chuoiNgayThucTe;
            ngàyBắtĐầuValue = chuoiNgayThucTe;
        }

        if (this.mode === 'NEW') { const oC = document.getElementById('opt-cancel'); if (oC) oC.remove(); }
        else if (this.mode === 'RENEW' && !document.getElementById('opt-cancel')) {
            const sG = document.getElementById('r-goi'); if (sG) { const opt = new Option('HỦY ĐĂNG KÝ', 'HẾT HẠN'); opt.id = 'opt-cancel'; sG.add(opt); }
        }

        if (!gói || gói === "" || (this.mode === 'NEW' && gói === 'HẾT HẠN') || !ngàyBắtĐầuValue || ngàyBắtĐầuValue.trim() === "") {
            if (inputEnd) inputEnd.value = ""; if (inputTien) inputTien.value = "0"; if (this.mode === 'NEW' && gói === 'HẾT HẠN') document.getElementById('r-goi').value = "";
            this.ngayConLaiThucTe = 0; this.capNhatKhungChamSocKhachHang(); return;
        }

        const localStartDateString = ngàyBắtĐầuValue.replace(/-/g, '/');
        let date = new Date(localStartDateString);
        if (isNaN(date.getTime())) { if (inputEnd) inputEnd.value = ""; this.ngayConLaiThucTe = 0; return; }

        date.setHours(0, 0, 0, 0);

        const địnhDạngKiểuLịch = (dObj) => {
            const day = String(dObj.getDate()).padStart(2, '0');
            const month = String(dObj.getMonth() + 1).padStart(2, '0');
            return `${day}/${month}/${dObj.getFullYear()}`;
        };

        // Số tháng gốc + số tháng ưu đãi. Tiền giữ nguyên.
        if (gói === '1 THÁNG') {
            date.setMonth(date.getMonth() + 1 + thangTang);
            if (inputEnd) inputEnd.value = địnhDạngKiểuLịch(date);
            if (inputTien) inputTien.value = "199000";
        }
        else if (gói === '3 THÁNG') {
            date.setMonth(date.getMonth() + 3 + thangTang);
            if (inputEnd) inputEnd.value = địnhDạngKiểuLịch(date);
            if (inputTien) inputTien.value = "500000";
        }
        else if (gói === 'HẾT HẠN') {
            if (inputEnd) inputEnd.value = "HỦY NGAY";
            if (inputTien) inputTien.value = "0";
        }

        let diffDays = 0;
        if (gói !== 'HẾT HẠN') {
            const now = new Date();
            const today = new Date(`${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`);
            diffDays = Math.round((date - today) / 86400000);
            if (diffDays < 0) diffDays = 0;
        }
        this.ngayConLaiThucTe = diffDays;

        this.capNhatKhungChamSocKhachHang();
    },

    capNhatKhungChamSocKhachHang: function() {
        const gid = document.getElementById('r-gid').value || 'TỰ ĐỘNG SINH';
        const name = document.getElementById('r-name').value.trim() || 'Chưa nhập tên';
        const goi = document.getElementById('r-goi').value;
        const startVal = document.getElementById('r-start').value;
        const endVal = document.getElementById('r-end').value;
        const tienVal = document.getElementById('r-tien').value || 0;

        document.getElementById('display-customer-info').innerText = `${gid} ( ${name} )`;

        let startFormatted = '--/--/----';
        if (startVal) {
            const [y, m, d] = startVal.split('-');
            startFormatted = `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
        }

        let endFormatted = '--/--/----';
        let endDateObj = null;

        if (endVal && endVal !== "HỦY NGAY") {
            const parts = endVal.match(/\d+/g);

            if (parts && parts.length >= 3) {
                const d = parseInt(parts[0], 10);
                const m = parseInt(parts[1], 10);
                const y = parseInt(parts[2], 10);

                endFormatted = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
                endDateObj = new Date(y, m - 1, d);
                endDateObj.setHours(0, 0, 0, 0);
            } else {
                endFormatted = endVal;
            }
        } else if (endVal === "HỦY NGAY") {
            endFormatted = "HỦY NGAY";
        }

        let diffDays = 0;
        if (endDateObj && !isNaN(endDateObj.getTime())) {
            const now = new Date();
            const today = new Date(`${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`);
            diffDays = Math.round((endDateObj - today) / (1000 * 60 * 60 * 24));
            if (diffDays < 0) diffDays = 0;
        }

        // Hiện thêm "(+X tháng ưu đãi)" ở khung bên phải khi có tick ưu đãi
        document.getElementById('lbl-goi').innerText = goi + (this.thangTang ? ` (+${this.thangTang} tháng ưu đãi)` : '');
        document.getElementById('lbl-time').innerText = `${startFormatted} → ${endFormatted}`;
        document.getElementById('lbl-days').innerText = (goi === 'HẾT HẠN' || endVal === "HỦY NGAY") ? '0 ngày' : `${diffDays} ngày`;
        document.getElementById('lbl-tien').innerText = Number(tienVal).toLocaleString('vi-VN') + 'đ';
    },

    dangKySuKienCopy: function() {
        const copyGidBox = document.getElementById('copy-gid-box');
        if (copyGidBox) {
            copyGidBox.addEventListener('click', () => {
                const textToCopy = document.getElementById('display-customer-info').innerText;
                this.thucHienCopy(textToCopy, "Đã copy Mã GID & Tên khách hàng!");
            });
        }

        const copyTextBox = document.getElementById('copy-text-box');
        if (copyTextBox) {
            copyTextBox.addEventListener('click', () => {
                const goi = document.getElementById('lbl-goi').innerText;
                const time = document.getElementById('lbl-time').innerText;
                const days = document.getElementById('lbl-days').innerText;
                const tien = document.getElementById('lbl-tien').innerText;

                const fullText = `GIA HẠN THANH TOÁN NHÓM\n• Gói: ${goi}\n• Thời gian: ${time}\n• Còn lại: ${days}\n• Số tiền: ${tien}`;
                this.thucHienCopy(fullText, "Đã copy mẫu văn bản gia hạn nhóm!");
            });
        }
    },

    thucHienCopy: function(text, successMsg) {
        navigator.clipboard.writeText(text).then(() => {
            if (typeof NotiModule !== 'undefined') {
                NotiModule.show(successMsg, "success");
            } else {
                alert(successMsg);
            }
        }).catch(err => {
            console.error('Lỗi bộ nhớ đệm: ', err);
        });
    },

    taoHoaDon: function () {
        return IdHoaDonModule.sinhMaDuyNhat();
    },

    guiThuChi(gid, hD, name, goi, tien) {
        if (goi === "HẾT HẠN") return Promise.resolve(); const cleanUrl = this.FB_URL.replace(/\/$/, ''); const bY = new Date();
        const thoiGianTao = bY.toLocaleDateString('vi-VN') + ' ' + bY.toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'});
        const ngayGiaoDich = bY.getFullYear() + '-' + String(bY.getMonth() + 1).padStart(2, '0') + '-' + String(bY.getDate()).padStart(2, '0');

        const payload = {
            gid: gid,
            hoaDon: hD,
            khachHang: name,
            ghiChu: goi,
            loaiGd: "R199",
            soTien: Number(tien),
            mode: "THU TIỀN",
            adminName: (typeof UserModule !== 'undefined' ? UserModule.uName : "ADMIN"),
            thoiGian: thoiGianTao,
            ngayGiaoDich
        };
        return fetch(`${cleanUrl}/thuchi/${hD}.json${this.FB_KEY?'?auth='+this.FB_KEY:''}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(e => console.log("Lỗi ghi Thu Chi:", e));
    },

    submitR199k: function() {
        if (this.isSubmitting) return;

        const gid = document.getElementById('r-gid').value.trim().toUpperCase();
        const name = document.getElementById('r-name').value.trim();
        const gmail = document.getElementById('r-gmail').value.trim();
        const goi = document.getElementById('r-goi').value;
        const start = document.getElementById('r-start').value;
        const end = document.getElementById('r-end').value;
        const tien = document.getElementById('r-tien').value;
        const hoaDon = this.taoHoaDon();
        const adminName = (typeof UserModule !== 'undefined' ? UserModule.uName : "ADMIN");
        const thangTang = this.thangTang || 0; // số tháng ưu đãi tại thời điểm bấm gửi

        if (this.mode === 'RENEW' && (!gid || gid === "TỰ ĐỘNG SINH")) {
            if (typeof NotiModule !== 'undefined') NotiModule.show("Vui lòng gõ mã GID để tìm kiếm khách hàng gia hạn!", "error");
            return;
        }
        if (!name) {
            if (typeof NotiModule !== 'undefined') NotiModule.show("Vui lòng gõ tên khách hàng!", "error");
            return;
        }

const phone = document.getElementById('r-phone').value.trim();
if (phone && !/^0\d{9}$/.test(phone)) {
    if (typeof NotiModule !== 'undefined') NotiModule.show("Số điện thoại phải gồm 10 số, bắt đầu bằng 0!", "error");
    document.getElementById('r-phone').focus();
    return;
}

        if (!goi || goi === "") {
            if (typeof NotiModule !== 'undefined') {
                NotiModule.show("Bạn chưa chọn gói đăng kí!", "error");
            } else {
                alert("Bạn chưa chọn gói đăng kí!");
            }
            document.getElementById('r-goi').focus();
            return;
        }

        function chuanHoaNgayVN(dateInputValue) {
            if (!dateInputValue) return "";
            let inputStr = String(dateInputValue).trim();

            if (inputStr.includes("-")) {
                const parts = inputStr.split("-");
                if (parts.length === 3 && parts[0].length === 4) {
                    return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
                }
            }

            if (inputStr.includes("/")) {
                const parts = inputStr.split("/");
                if (parts.length === 3) {
                    if (parts[0].length === 4) {
                        return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
                    }
                    return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
                }
            }

            try {
                let cleanStr = inputStr.replace(/thg\s*/gi, '').replace(/,/g, '');
                const d = new Date(cleanStr);
                if (!isNaN(d.getTime())) {
                    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                }
            } catch (e) {
                console.error("Lỗi parse ngày:", e);
            }

            return inputStr;
        }

        const formattedStart = chuanHoaNgayVN(start);
        const formattedEnd = chuanHoaNgayVN(end);

        const btn = document.getElementById('btn-add-r199k');
        const originalText = btn ? btn.innerText : "NHẬP DỮ LIỆU BẢNG";
        if (btn) {
            btn.innerText = "ĐANG ĐỒNG BỘ...";
            btn.disabled = true;
        }
        this.isSubmitting = true;

        const payload = {
            action: this.mode, gid, name, phone, gmail, goi,
            start: formattedStart, end: formattedEnd, tien, hoaDon, adminName,
            ngayConLai: this.ngayConLaiThucTe || 0,
            uuDai: thangTang > 0,      // có tick ưu đãi hay không
            thangTang: thangTang       // số tháng được tặng (0 / 1 / 2)
        };
        const cleanUrl = this.FB_URL.replace(/\/$/, '');
        const targetUrl = `${cleanUrl}/r199k_members/${gid}/${hoaDon}.json${this.FB_KEY ? '?auth=' + this.FB_KEY : ''}`;
        const checkUrl = `${cleanUrl}/r199k_members/${gid}.json?shallow=true${this.FB_KEY ? '&auth=' + this.FB_KEY : ''}`;

        // Kiểm tra GID đã có trên Firebase chưa, có rồi thì tính là gia hạn
        fetch(checkUrl)
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(daCo => {
            if (daCo) payload.action = 'RENEW';
            return fetch(targetUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        })
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(res => {
            if (res) {
                this.giuKhach = null; // lưu xong thì bỏ GID đang giữ
                const hanhDong = payload.action === 'RENEW' ? 'gia hạn' : 'tạo';

                if (typeof NotiModule !== 'undefined') {
                    NotiModule.show(`Bạn đã ${hanhDong} thành công khách hàng ${name}!`, "success");
                } else if (typeof NotificationModule !== 'undefined') {
                    NotificationModule.show(`Bạn đã ${hanhDong} thành công khách hàng ${name}!`, "success");
                }

                let asyncTasks = [this.guiThuChi(gid, hoaDon, name, goi, tien)];

                // Gửi mail qua Google Apps Script, chạy ngầm
                if (gmail && gmail.includes("@") && goi !== 'HẾT HẠN') {
                    const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwPrzosseUHUOiJX6bzVhYvD8OxCREzbE2c9jr8u2Z1F46XGL0fDBBISQjkyW4Cdzz5/exec";

                    fetch(APPS_SCRIPT_URL, {
                        method: "POST",
                        mode: "no-cors",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            action: "sendMailR199k",
                            gid: gid,
                            name: name,
                            gmail: gmail,
                            goi: goi,
                            start: formattedStart,
                            end: formattedEnd,
                            hoaDon: hoaDon,
                            thangTang: thangTang   // Apps Script có thể dùng để ghi chú ưu đãi trong mail
                        })
                    }).catch(errMail => console.error("Lỗi gọi hàm gửi mail chạy ngầm:", errMail));
                }

                Promise.allSettled(asyncTasks).finally(() => {
                    if (typeof ThuChiModule !== "undefined" && typeof ThuChiModule.taiHoatDongHomNay === 'function')
                        ThuChiModule.taiHoatDongHomNay();

                    if (document.getElementById("r-name")) document.getElementById("r-name").value = "";
                    if (document.getElementById("r-gmail")) document.getElementById("r-gmail").value = "";
                    if (document.getElementById("r-goi")) document.getElementById("r-goi").value = "";
                    if (document.getElementById("r-promo")) document.getElementById("r-promo").checked = false; // bỏ tick ưu đãi

                    if (document.getElementById("r-start")) {
                        document.getElementById("r-start").value = new Date().toISOString().split("T")[0];
                    }

                    this.setMode("NEW"); this.tựĐộngSinhGid(); this.tínhNgàyKếtThúc();
                });
            } else {
                if (typeof NotiModule !== 'undefined') NotiModule.show("Lỗi cấu trúc phản hồi!", "error");
            }
        })
        .catch(err => {
            console.error("Lỗi đồng bộ hệ thống:", err);
            if (typeof NotiModule !== 'undefined') NotiModule.show("Mất kết nối mạng, vui lòng kiểm tra lại!", "error");
        })
        .finally(() => {
            this.isSubmitting = false; if (btn) { btn.innerText = originalText; btn.disabled = false; }
        });
    }
};

document.addEventListener("DOMContentLoaded", () => {
    R199kModule.init();
});



    // Bộ lọc nâng cao: Lọc danh sách thành viên theo trạng thái và thời gian gia hạn

(function () {
    const $ = id => document.getElementById(id);

    const parseVN = s => {
        const p = String(s || '').match(/\d+/g);
        if (!p || p.length < 3) return null;
        const d = new Date(+p[2], +p[1] - 1, +p[0]);
        return isNaN(d.getTime()) ? null : d;
    };

    // Lấy hóa đơn CUỐI CÙNG của 1 khách: ngày bắt đầu mới nhất, bằng nhau thì ngày kết thúc mới nhất
    function layHoaDonCuoi(invs) {
        let best = null, bs = -1, be = -1;
        invs.forEach(inv => {
            if (!inv || !inv.gid) return;
            const s = parseVN(inv.start), e = parseVN(inv.end);
            const sv = s ? s.getTime() : 0;
            const ev = e ? e.getTime() : 0;
            if (!best || sv > bs || (sv === bs && ev > be)) { best = inv; bs = sv; be = ev; }
        });
        return best;
    }

    // Map gid -> hóa đơn cuối cùng
    function taoBanDo() {
        const map = {};
        const raw = R199kModule.rawFbMembers;
        if (raw && Object.keys(raw).length) {
            Object.keys(raw).forEach(gid => {
                const last = layHoaDonCuoi(Object.values(raw[gid] || {}));
                if (last) map[gid] = last;
            });
        } else {
            // Dự phòng (khi đang hiện kết quả tìm kiếm 1 khách)
            (R199kModule.cachedMembers || []).forEach(i => { map[i.gid] = i; });
        }
        return map;
    }

    function apply() {
        if (typeof R199kModule === 'undefined') return;
        const container = $('r199k-member-container');
        if (!container) return;

        const type = document.querySelector('input[name="advType"]:checked').value;
        const time = $('advTime').value;

        const today = new Date(); today.setHours(0, 0, 0, 0);
        const from30 = new Date(today); from30.setDate(from30.getDate() - 29);

        let custom = null;
        if (time === 'CUSTOM' && $('advDate').value) {
            const [y, m, d] = $('advDate').value.split('-').map(Number);
            custom = new Date(y, m - 1, d);
        }

        const map = taoBanDo();

        let shown = 0;
        container.querySelectorAll('.member-item').forEach(el => {
            const inv = map[el.dataset.gid];
            let ok = true;

            if (inv) {
                const end = parseVN(inv.end);
                const start = parseVN(inv.start);

                // Số ngày còn lại tính từ ngày kết thúc của hóa đơn cuối. 0 ngày trở xuống = hết hạn
                const ngayConLai = end ? Math.round((end - today) / 86400000) : 0;
                const isExpired = String(inv.goi || '').includes('HẾT HẠN') || !end || ngayConLai <= 0;
                const isNew = inv.action === 'NEW';

                if (type === 'NEW' && !isNew) ok = false;
                if (type === 'EXPIRED' && !isExpired) ok = false;

                if (ok && time !== 'ALL') {
                    // Hết hạn: theo ngày kết thúc. Còn lại: theo ngày bắt đầu
                    const ref = (type === 'EXPIRED' && end) ? end : start;
                    if (!ref) ok = false;
                    else if (time === 'TODAY') ok = ref.getTime() === today.getTime();
                    else if (time === 'LAST30') ok = ref >= from30 && ref <= today;
                    else if (time === 'CUSTOM' && custom) ok = ref.getTime() === custom.getTime();
                }
            }

            el.style.display = ok ? '' : 'none';
            if (ok) shown++;
        });

        const countSpan = $('customerCount');
        if (countSpan) countSpan.textContent = `${shown} Thành viên`;
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (typeof renderIcons === 'function') renderIcons();
        const btn = $('advFilterBtn'), panel = $('advFilterPanel');
        if (!btn || !panel) return;

        btn.addEventListener('click', e => { e.stopPropagation(); panel.hidden = !panel.hidden; });
        panel.addEventListener('click', e => e.stopPropagation());
        document.addEventListener('click', () => { panel.hidden = true; });

        document.querySelectorAll('input[name="advType"]').forEach(r =>
            r.addEventListener('change', () => {
                const st = $('filterStatus');
                if (r.value === 'EXPIRED' && r.checked && st && st.value === 'REGISTERED') {
                    st.value = 'ALL';
                    st.dispatchEvent(new Event('change'));
                }
                apply();
            }));

        $('advTime').addEventListener('change', () => {
            const isCustom = $('advTime').value === 'CUSTOM';
            $('advDate').hidden = !isCustom;
            if (isCustom && !$('advDate').value) $('advDate').value = new Date().toISOString().split('T')[0];
            apply();
        });
        $('advDate').addEventListener('change', apply);

        const container = $('r199k-member-container');
        if (container) new MutationObserver(apply).observe(container, { childList: true });
    });
})();

(function () {
    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text);
        }
        // Dự phòng khi trình duyệt không cho dùng clipboard API
        return new Promise((resolve, reject) => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy') ? resolve() : reject(); }
            catch (e) { reject(e); }
            finally { document.body.removeChild(ta); }
        });
    }

    // Bắt ở pha capture để chạy trước onclick cũ (cái điền GID vào ô tìm kiếm)
    document.addEventListener('click', (e) => {
        const el = e.target.closest('.member-item-gid');
        if (!el) return;

        e.stopPropagation();
        const gid = (el.dataset.gid || el.textContent || '').trim();
        if (!gid) return;

        copyText(gid).then(() => {
            if (typeof NotiModule !== 'undefined') NotiModule.show('Đã copy mã GID: ' + gid, 'success');
            el.classList.add('gid-copied');
            setTimeout(() => el.classList.remove('gid-copied'), 800);
        }).catch(() => {
            if (typeof NotiModule !== 'undefined') NotiModule.show('Không copy được, hãy thử lại!', 'error');
        });
    }, true);
})();


// ==========================================================================
// HÀM DÙNG CHUNG: TỰ ĐỘNG TÌM KHÁCH HÀNG CHO FORM R199K (type: 'GID' hoặc 'NAME')
// ==========================================================================
function tựĐộngTìmKiếmKháchHàng(context, type = 'GID') {
    if (context.mode !== 'RENEW' || context.isAutofilling) return;

    const iG = document.getElementById('r-gid'),
          iN = document.getElementById('r-name'),
          iGm = document.getElementById('r-gmail'),
          sG = document.getElementById('r-goi');

    if (!iG || !iN) return; // Chặn lỗi crash nếu giao diện thiếu thẻ HTML cốt lõi

    let kw = type === 'GID' ? iG.value.trim().toUpperCase() : iN.value.trim();

    // BỘ LỌC CHẶN LỖI: Không tìm kiếm nếu từ khóa là chữ "ADMIN", "CHỜ TỰ ĐỘNG" hoặc trống rỗng
    if (kw === "ADMIN" || kw === "CHỜ TỰ ĐỘNG" || kw === "") return;
    if ((type === 'GID' && kw.length < 5) || (type === 'NAME' && kw.length < 3)) return;

    const cId = ++context.searchId, cleanUrl = context.FB_URL.replace(/\/$/, '');

    fetch(`${cleanUrl}/r199k_members.json${context.FB_KEY ? '?auth=' + context.FB_KEY : ''}`)
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(res => {
        if (cId !== context.searchId || !res) return;

        let allInvoices = [];
        Object.keys(res).forEach(gidKey => {
            if (res[gidKey] && typeof res[gidKey] === 'object') {
                Object.keys(res[gidKey]).forEach(invoiceKey => {
                    let invData = res[gidKey][invoiceKey];
                    if (invData && typeof invData === 'object') {
                        allInvoices.push({
                            ...invData,
                            hoaDon: invoiceKey,
                            gid: invData.gid || gidKey
                        });
                    }
                });
            }
        });

        let customerRows = allInvoices.filter(i => type === 'GID' ? (i.gid || '').toUpperCase() === kw : (i.name || '').toLowerCase().includes(kw.toLowerCase()));

        if (customerRows.length > 0) {
const so = s => String(s || '').split('/').reverse().join('');
let found = customerRows
    .filter(i => i.gid === customerRows[0].gid)
    .sort((a, b) => so(b.start).localeCompare(so(a.start)) || so(b.end).localeCompare(so(a.end)))[0];

            // Đưa khách hàng vừa tìm được lên đầu danh sách
            if (typeof context.capNhatDanhSachTimKiem === 'function') {
                context.capNhatDanhSachTimKiem(found);
            }

            context.currentGhiChu = found.ghiChu || "";
            context.isAutofilling = true;

            type === 'GID' ? (iN.value = found.name) : (iG.value = found.gid);
            if (iGm) iGm.value = found.gmail || "";
            document.getElementById('r-phone').value = found.phone || "";

if (sG && found.goi && found.goi !== 'HẾT HẠN') {
                // RENEW: giữ nguyên gói đang chọn, chỉ điền khi chưa chọn gói
                if (!sG.value.trim()) sG.value = found.goi.toString().trim().toUpperCase();
                sG.dispatchEvent(new Event('change'));
            }

            // Kích hoạt hàm xử lý ngày kết thúc (nếu file gọi có khai báo)
            if (typeof context.tínhNgàyKếtThúc === 'function') {
                context.tínhNgàyKếtThúc();
            }

            if (typeof NotiModule !== 'undefined') {
                NotiModule.show(`Đã tìm thấy: ${found.name}!`, "success");
            }
            setTimeout(() => context.isAutofilling = false, 100);
        } else if (type === 'GID') {
            if (typeof NotiModule !== 'undefined') {
                NotiModule.show(`Không thấy khách hàng: ${kw}`, "error");
            }
        }
    }).catch(e => {
        console.log("Lỗi hệ thống truy vấn:", e);
        context.isAutofilling = false;
    });
}