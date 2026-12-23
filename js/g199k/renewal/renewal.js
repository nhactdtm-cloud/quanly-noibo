// js/r199k/renewal.js - FULL RENEWAL MODULE FIREBASE COMPLETE (SIÊU TIẾT KIỆM DÒNG)
const RenewalModule = {
    getFBConfig() {
        return {
           url: String(FirebaseConfig.URL).replace(/\/$/, ''),
           key: FirebaseConfig.KEY
        };
    },

    // ======================================================================
    // ĐỒNG BỘ CRM: xóa hóa đơn -> xóa luôn nội dung CRM đã tạo cho hóa đơn đó
    //   crm/care/{gid} = các lần tích thông báo + lựa chọn GIA HẠN MỚI / HỦY ĐĂNG KÍ
    //   crm/fin/{gid}  = bản chụp lúc chốt (để dòng vẫn hiện ở HOÀN THÀNH sau khi nhập R199)
    // Chỉ xóa khi LIÊN QUAN tới hóa đơn bị xóa:
    //   (1) hóa đơn có ngày kết thúc trùng chu kỳ CRM đang lưu (care/fin.endDate), hoặc
    //   (2) hóa đơn được nhập ngay sau khi chốt (ngày bắt đầu nằm trong 7 ngày kể từ ngày chốt)
    //       -> chính là hóa đơn tạo ra từ lựa chọn GIA HẠN MỚI / HỦY ĐĂNG KÍ trong CRM.
    // Hóa đơn cũ không liên quan thì giữ nguyên nội dung CRM.
    // ======================================================================
    _ymd(s) {
        const t = String(s || '').trim(); let m;
        if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
        return '';   // "HỦY NGAY" hoặc rỗng
    },

    _ngayTs(ts) { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },

    xoaTatCaCRM(gid) {
        if (!gid) return Promise.resolve();
        const cfg = this.getFBConfig(), q = cfg.key ? '?auth=' + cfg.key : '';
        return Promise.all(['care', 'fin'].map(n => fetch(`${cfg.url}/crm/${n}/${gid}.json${q}`, { method: "DELETE" })));
    },

    donCRMKhiXoaHoaDon(gid, inv) {
        if (!gid) return Promise.resolve(false);
        const cfg = this.getFBConfig(), q = cfg.key ? '?auth=' + cfg.key : '';
        const get = p => fetch(`${cfg.url}/${p}.json${q}`).then(r => r.ok ? r.json() : null);
        const iEnd = this._ymd(inv && inv.end), iStart = this._ymd(inv && inv.start);

        return Promise.all([get(`crm/care/${gid}`), get(`crm/fin/${gid}`)]).then(([care, fin]) => {
            if (!care && !fin) return false;                                   // khách chưa có nội dung CRM

            const trungChuKy = !!iEnd && ((care && care.endDate === iEnd) || (fin && fin.endDate === iEnd));
            const mocChot = (fin && fin.at) || (care && care.l3);              // thời điểm chốt GIA HẠN / HỦY
            let nhapSauChot = false;
            if (mocChot && iStart) {
                const diff = (new Date(iStart + 'T00:00:00') - new Date(this._ngayTs(mocChot) + 'T00:00:00')) / 864e5;
                nhapSauChot = diff >= 0 && diff <= 7;
            }
            if (!trungChuKy && !nhapSauChot) return false;                      // không liên quan CRM -> giữ nguyên

            return this.xoaTatCaCRM(gid).then(() => true);
        }).catch(e => { console.error("Lỗi dọn CRM:", e); return false; });
    },

    hienThiLichSuGiaHan(gid) {
        if (!gid) return; this.khoiTaoKhungGiaoDien();
        const hC = document.getElementById('renewal-history-list'), tC = document.getElementById('renewal-history-title');
        tC.innerText = `Đang tải lịch sử: ${gid}...`; hC.innerHTML = '<div class="renewal-loading">Đang tải lịch sử...</div>';

        const cfg = this.getFBConfig();
        fetch(`${cfg.url}/r199k_members/${gid}.json?_nocache=${Date.now()}${cfg.key ? '&auth='+cfg.key : ''}`)
        .then(r => r.ok ? r.json() : Promise.reject()).then(res => {
            if (!res) { hC.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không có lịch sử dữ liệu.</div>'; return; }

            let invoiceObj = res;
            if (res.history) {
                invoiceObj = res.history;
            }

            // Chuyển đối tượng Object từ Firebase thành mảng các hóa đơn sạch
            let data = Object.values(invoiceObj).filter(item => item && typeof item === 'object' && item.hoaDon);

            if (data.length === 0) {
                hC.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không tìm thấy bản ghi hóa đơn hợp lệ.</div>';
                return;
            }

            tC.innerText = `KH: ${res.name || data[0]?.name || "Thành viên"} (${gid})`; hC.innerHTML = '';

            // Sắp xếp GIẢM DẦN theo mã Hóa Đơn (mới nhất lên đầu)
            data.sort((a, b) => (b.hoaDon || '').localeCompare(a.hoaDon || ''));

            // Đánh số Lần: mới nhất = Lần 1
            data.forEach((item, idx) => {
                item.soLanGiaHanThucTe = idx + 1;
            });

            data.forEach((item) => {
                const rowDiv = document.createElement('div'); rowDiv.className = `renewal-history-item ${item.goi === 'HẾT HẠN' ? 'cancelled' : ''}`;
                const startFmt = item.start ? item.start.split('-').reverse().join('/') : '--/--/----';

                let diff = Number(item.ngayConLai !== undefined ? item.ngayConLai : 0);

                let labelDays = "";
                if (item.goi === 'HẾT HẠN' || item.end === 'HỦY NGAY') {
                    labelDays = 'Hủy';
                } else if (diff < 0) {
                    labelDays = `Quá hạn: ${Math.abs(diff)} ngày`;
                } else {
                    labelDays = `Còn lại: ${diff} ngày`;
                }

                rowDiv.innerHTML = `
                    <div class="renewal-item-header">
                        <span class="renewal-badge-count">Lần ${item.soLanGiaHanThucTe}</span>
                        <span class="renewal-item-package">${item.goi || '1 THÁNG'}</span>
                    </div>
                    <div class="renewal-item-body">
                        <div class="renewal-time-line">
                            <div class="renewal-days-left ..."><span><span data-emoji="bat-dau"></span> Bắt đầu:</span> <b>${startFmt}</b></div>
                            <div class="renewal-days-left ..."><span><span data-emoji="ket-thuc"></span> Kết thúc:</span> <b>${item.end || '--/--/----'}</b></div>
                            <span class="renewal-days-left ..."><span data-emoji="con-lai"></span> ${labelDays}</span>
                            <div class="renewal-invoice-text">Mã HD: ${item.hoaDon || 'Không có'}</div>
                        </div>
                        <div class="renewal-action-area">
                            <button type="button" class="renewal-btn-edit" title="Chỉnh sửa" aria-label="Chỉnh sửa"><img src="${ICON_BASE_PATH}${ICON_LIBRARY['chinh-sua']}" alt=""></button>
                            ${UIButton.deleteCircle(`btn-del-ls-${item.hoaDon}`, 'Xóa giao dịch lỗi')}
                        </div>
                    </div>
                `;

                hC.appendChild(rowDiv);

                rowDiv.querySelector('.renewal-btn-edit').onclick = () => this.batDauSua(gid, item.hoaDon);

                UIButton.setupDeleteEvent(`btn-del-ls-${item.hoaDon}`, () => {
                    // truyền cả hóa đơn (item) để biết ngày bắt đầu / kết thúc -> dọn CRM liên quan
                    this.xoaGiaoDichLoiByHoaDon(item.hoaDon, item.soLanGiaHanThucTe, rowDiv, item.adminName, item);
                });
            });
        }).catch(err => { console.error("Lỗi:", err); tC.innerText = `📜 Lịch Sử Gia Hạn: ${gid}`; hC.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không thể kết nối dữ liệu.</div>'; });
    },

    // ======================================================================
    // CHỈNH SỬA HÓA ĐƠN (sửa ngay trên form chính R199)
    // ======================================================================
    dangSua: null,      // { gid, hd, item }
    dangLuu: false,
    tinhNgayGoc: null,  // hàm tính ngày gốc của form

    _bao(m, t = 'error') { typeof NotiModule !== 'undefined' ? NotiModule.show(m, t) : alert(m); },
    _toVN(s) { return s.split('-').reverse().join('/'); },

    async _goiFB(path, data) {
        const cfg = this.getFBConfig(), q = cfg.key ? '?auth=' + cfg.key : '';
        const r = await fetch(`${cfg.url}/${path}.json${q}`, data ? { method: 'PATCH', body: JSON.stringify(data) } : {});
        if (!r.ok) throw new Error(r.status);
        return r.json();
    },

    // Khi đang sửa: tính ngày nhưng KHÔNG ép ngày bắt đầu về hôm nay
    _ganTinhNgay() {
        if (this.tinhNgayGoc) return;
        const M = this, goc = this.tinhNgayGoc = R199kModule.tínhNgàyKếtThúc;
        R199kModule.tínhNgàyKếtThúc = function () {
            if (!M.dangSua) return goc.call(this);
            const goi = document.getElementById('r-goi').value, start = document.getElementById('r-start').value;
            const tang = this.capNhatUuDai(goi);
            if (!start || (goi !== '1 THÁNG' && goi !== '3 THÁNG')) return;
            const [y, m, d] = start.split('-').map(Number);
            const end = new Date(y, m - 1 + (goi === '3 THÁNG' ? 3 : 1) + tang, d);
            document.getElementById('r-end').value = M._toVN(M._ngayTs(end));
            document.getElementById('r-tien').value = goi === '3 THÁNG' ? '500000' : '199000';
        };
    },

    async batDauSua(gid, hd) {
        const role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        if (role !== 'MASTER' && role !== 'MANAGER') return this._bao('Từ chối quyền sửa!');

        let item;
        try { item = await this._goiFB(`r199k_members/${gid}/${hd}`); }
        catch (e) { console.error(e); return this._bao('Không tải được hóa đơn!'); }
        if (!item) return this._bao('Không tìm thấy hóa đơn!');

        const $ = id => document.getElementById(id);
        this.dongPopup();
        this._ganTinhNgay();
        if (R199kModule.mode !== 'RENEW') R199kModule.setMode('RENEW');
        R199kModule.searchId++;              // bỏ lượt tìm kiếm đang chạy
        R199kModule.isAutofilling = true;    // tạm tắt tự tìm kiếm khi đang sửa
        this.dangSua = { gid, hd, item };

        $('r-gid').value = gid;
        $('r-gid').readOnly = true;
        $('r-name').value = item.name || '';
        if ($('r-phone')) $('r-phone').value = item.phone || '';
        $('r-gmail').value = item.gmail || '';
        $('r-goi').value = item.goi || '';
        $('r-start').value = this._ymd(item.start);
        $('r-promo').checked = !!item.uuDai;
        R199kModule.capNhatUuDai(item.goi);
        $('r-end').value = item.end || '';
        $('r-tien').value = item.tien || 0;
        ['r-goi', 'r-start', 'r-promo'].forEach(id => $(id).disabled = item.goi === 'HẾT HẠN');

        $('btn-add-r199k').innerText = 'LƯU CHỈNH SỬA';
        if (!$('btn-huy-sua')) {
            const b = document.createElement('button');
            b.type = 'button'; b.id = 'btn-huy-sua'; b.className = 'renewal-btn-cancel';
            b.textContent = '✕ Hủy';
            b.onclick = () => this.thoatSua();
            $('btn-add-r199k').before(b);
            b.parentElement.classList.add('renewal-editing');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    thoatSua() {
        if (!this.dangSua) return;
        const $ = id => document.getElementById(id);
        this.dangSua = null;
        R199kModule.isAutofilling = false;
        $('btn-huy-sua')?.parentElement.classList.remove('renewal-editing');
        $('btn-huy-sua')?.remove();
        $('btn-add-r199k').innerText = 'NHẬP DỮ LIỆU BẢNG';
        ['r-goi', 'r-start', 'r-promo'].forEach(id => $(id).disabled = false);
        $('r-gid').value = '';
        $('r-gid').readOnly = false;
        if ($('r-phone')) $('r-phone').value = '';
        R199kModule.khoiPhucBanDau();
    },

    async luuSua() {
        if (this.dangLuu) return;
        const $ = id => document.getElementById(id);
        const val = id => $(id) ? $(id).value.trim() : '';
        const { gid, hd, item } = this.dangSua;

        const chung = { name: val('r-name'), gmail: val('r-gmail') };
        if ($('r-phone')) chung.phone = val('r-phone');
        if (!chung.name) return this._bao('Vui lòng nhập tên khách hàng!');
        if (chung.phone && !/^0\d{9}$/.test(chung.phone)) return this._bao('Số điện thoại không hợp lệ!');

        let rieng = {};
        if (item.goi !== 'HẾT HẠN') {
            const goi = val('r-goi'), start = val('r-start'), end = val('r-end');
            if (goi !== '1 THÁNG' && goi !== '3 THÁNG') return this._bao('Khi sửa chỉ chọn 1 THÁNG hoặc 3 THÁNG!');
            if (!start || !this._ymd(end)) return this._bao('Ngày không hợp lệ!');
            const homNay = new Date(); homNay.setHours(0, 0, 0, 0);
            const conLai = Math.round((new Date(this._ymd(end) + 'T00:00:00') - homNay) / 864e5);
            rieng = {
                goi, start: this._toVN(start), end, tien: val('r-tien'),
                thangTang: R199kModule.thangTang, uuDai: R199kModule.thangTang > 0,
                ngayConLai: Math.max(0, conLai)
            };
        }

        const btn = $('btn-add-r199k');
        this.dangLuu = true; btn.disabled = true; btn.innerText = 'ĐANG LƯU...';
        try {
            const tatCa = await this._goiFB(`r199k_members/${gid}`) || {};
            if (!tatCa[hd]) throw new Error('Hóa đơn đã bị xóa');
            const dsHD = Object.keys(tatCa).filter(k => tatCa[k] && tatCa[k].hoaDon);

            // Tên / SĐT / Gmail: mọi lần gia hạn. Gói / ngày / tiền: chỉ hóa đơn đang sửa
            const capNhat = {};
            dsHD.forEach(k => Object.entries(chung).forEach(([f, v]) => capNhat[`${k}/${f}`] = v));
            Object.entries(rieng).forEach(([f, v]) => capNhat[`${hd}/${f}`] = v);
            await this._goiFB(`r199k_members/${gid}`, capNhat);

            // Đồng bộ Thu Chi (chỉ đơn đang tồn tại)
            await Promise.all(dsHD.map(async k => {
                if (!await this._goiFB(`thuchi/${k}`)) return;
                const tc = { khachHang: chung.name };
                if (k === hd && rieng.goi) { tc.ghiChu = rieng.goi; tc.soTien = Number(rieng.tien); }
                await this._goiFB(`thuchi/${k}`, tc);
            }));

            this._bao('Đã cập nhật thành công!', 'success');
            this.thoatSua();
            R199kModule.taiDanhSachThanhVienTheoUser();
            if (typeof ThuChiModule !== 'undefined' && ThuChiModule.taiHoatDongHomNay) ThuChiModule.taiHoatDongHomNay();
        } catch (e) {
            console.error('Lỗi sửa:', e);
            btn.innerText = 'LƯU CHỈNH SỬA';
            this._bao('Lưu thất bại, vui lòng thử lại!');
        } finally {
            this.dangLuu = false; btn.disabled = false;
        }
    },

    xoaGiaoDichLoiByHoaDon(hoaDon, lanGiaHan, elementDiv, adminName, inv) {
        const role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        if (role !== "MASTER" && role !== "MANAGER") return typeof NotiModule !== 'undefined' ? NotiModule.show("Từ chối quyền xóa!", "error") : alert("Từ chối quyền xóa!");
        if (!hoaDon) return alert("Giao dịch không có mã hóa đơn!");
        if (!confirm(`Bạn có chắc chắn muốn xóa lịch sử giao dịch [Lần ${lanGiaHan}] không?`)) return;

        elementDiv.style.opacity = "0.4"; elementDiv.style.pointerEvents = "none"; const cfg = this.getFBConfig();
        const titleText = document.getElementById('renewal-history-title').innerText;
        const match = titleText.match(/\(([^)]+)\)/); const gid = match ? match[1] : null;

        // LUỒNG XÓA ĐỒNG BỘ: Xóa song song hóa đơn ở cả nhánh dòng tiền và nhánh lịch sử nhóm
        Promise.all([
            fetch(`${cfg.url}/thuchi/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" }),
            gid ? fetch(`${cfg.url}/r199k_members/${gid}/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" }) : Promise.resolve()
        ])
        .then(() => {
            if (typeof ThuChiModule !== "undefined" && typeof ThuChiModule.taiHoatDongHomNay === 'function') ThuChiModule.taiHoatDongHomNay();
            if (typeof R199kModule !== "undefined" && typeof R199kModule.refreshRenewList === 'function') R199kModule.refreshRenewList();
            NotiModule.show("Đã xóa giao dịch rác thành công!", "success"); elementDiv.remove();

            // ĐỒNG BỘ CRM: hóa đơn này liên quan CRM thì xóa luôn nội dung CRM đã tạo
            this.donCRMKhiXoaHoaDon(gid, inv).then(daXoa => {
                if (daXoa && typeof NotiModule !== 'undefined') NotiModule.show("Đã xóa luôn nội dung CRM liên quan!", "success");
            });

            const container = document.getElementById('renewal-history-list');
            if (container && container.children.length === 0) container.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không còn lịch sử gia hạn nào.</div>';
        })
        .catch(err => { elementDiv.style.opacity = "1"; elementDiv.style.pointerEvents = "auto"; alert("Lỗi mạng xóa thất bại!"); });
    },

    xoaKhachHangR199kNeuCần(gid, hoaDon) {
        if (!gid) return; const cfg = this.getFBConfig();
        fetch(`${cfg.url}/r199k_members/${gid}.json${cfg.key ? '?auth='+cfg.key : ''}`)
        .then(r => r.json()).then(res => {
            // LUỒNG ĐỒNG BỘ CACHE NGẦM: Tìm và xóa phần tử lỗi trong LocalStorage của máy
            const cacheKey = 'r199k_members_cache';
            let localData = []; try { localData = JSON.parse(localStorage.getItem(cacheKey)) || []; } catch(e) { localData = []; }

            if (!res || Object.keys(res).length === 0) {
                // Nếu trên Firebase không còn hóa đơn nào -> Xóa trắng node GID trên Server
                fetch(`${cfg.url}/r199k_members/${gid}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" })
                .then(() => {
                    // Khách không còn hóa đơn nào -> xóa luôn toàn bộ nội dung CRM của khách này
                    this.xoaTatCaCRM(gid);
                    // Đồng thời xóa sổ khách hàng này khỏi bộ nhớ lưu ngầm LocalStorage
                    localData = localData.filter(item => item.gid !== gid);
                    localStorage.setItem(cacheKey, JSON.stringify(localData));
                    if (typeof R199kModule !== "undefined") R199kModule.taiDanhSachThanhVienTheoUser();
                });
            } else if (res[hoaDon]) {
                // Nếu vẫn còn các lần gia hạn cũ -> Chỉ xóa hóa đơn lỗi hiện tại trên Server
                const hdXoa = res[hoaDon];
                fetch(`${cfg.url}/r199k_members/${gid}/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" })
                .then(() => {
                    this.donCRMKhiXoaHoaDon(gid, hdXoa);                 // hóa đơn liên quan CRM thì dọn luôn CRM
                    // Cập nhật lại thông tin gói lưu ngầm trong máy bằng dữ liệu của hóa đơn còn lại mới nhất
                    let invoices = Object.values(res).filter(inv => inv && inv.hoaDon !== hoaDon);
                    invoices.sort((a, b) => (b.hoaDon || '').localeCompare(a.hoaDon || ''));

                    let idx = localData.findIndex(item => item.gid === gid);
                    if (idx !== -1 && invoices.length > 0) {
                        localData[idx] = { ...localData[idx], goi: invoices[0].goi, name: invoices[0].name };
                    } else if (idx !== -1) {
                        localData = localData.filter(item => item.gid !== gid);
                    }
                    localStorage.setItem(cacheKey, JSON.stringify(localData));
                    if (typeof R199kModule !== "undefined") R199kModule.taiDanhSachThanhVienTheoUser();
                });
            }
        }).catch(e => console.error("Lỗi dọn cache ngầm:", e));
    },

    khoiTaoKhungGiaoDien() {
        if (document.getElementById('renewal-history-popup')) { document.getElementById('renewal-history-popup').classList.add('show'); return; }
        const p = document.createElement('div'); p.id = 'renewal-history-popup'; p.className = 'renewal-popup-overlay show';
        p.innerHTML = `<div class="renewal-popup-content"><div class="renewal-popup-header"><h3 id="renewal-history-title">📜 Lịch Sử Gia Hạn</h3>${UIButton.closeModal("btn-close-renewal")}</div><div id="renewal-history-list" class="renewal-popup-body"></div></div>`;
        document.body.appendChild(p); UIButton.setupCloseEvent("btn-close-renewal", "renewal-history-popup");
    },

    dongPopup() { const p = document.getElementById('renewal-history-popup'); if (p) p.classList.remove('show'); },
    dinhDangNgay(dStr) { if (!dStr) return '--/--/----'; if (dStr.includes('/')) return dStr; const [y, m, d] = dStr.split('-'); return y && m && d ? `${d}/${m}/${y}` : dStr; }
};

// Đang sửa: nút đen = LƯU, đổi tab = thoát (bắt trước sự kiện cũ của form)
document.addEventListener('click', e => {
    if (!RenewalModule.dangSua) return;
    if (e.target.closest('#r-s-new, #r-s-renew')) return RenewalModule.thoatSua();
    if (e.target.closest('#btn-add-r199k')) {
        e.stopPropagation(); e.preventDefault();
        RenewalModule.luuSua();
    }
}, true);