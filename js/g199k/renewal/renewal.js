// js/r199k/renewal.js - FULL RENEWAL MODULE FIREBASE COMPLETE (SIÊU TIẾT KIỆM DÒNG)
const RenewalModule = {
    getFBConfig() {
        return {
            url: (typeof R199kModule !== 'undefined' ? R199kModule.FB_URL : "https://firebasedatabase.app").replace(/\/$/, ''),
            key: typeof R199kModule !== 'undefined' ? R199kModule.FB_KEY : ""
        };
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
            
            // 🌟 1. THUẬT TOÁN MỚI: Sắp xếp GIẢM DẦN theo mã Hóa Đơn (Hóa đơn mới nhất, sinh sau cùng sẽ lên ĐẦU mảng)
            data.sort((a, b) => (b.hoaDon || '').localeCompare(a.hoaDon || ''));
            
            // 🌟 2. Đánh số Lần: Phần tử đầu tiên (Mới nhất) sẽ là Lần 1, cũ hơn tăng dần thành Lần 2, Lần 3... khớp 100% hình vẽ
            data.forEach((item, idx) => {
                item.soLanGiaHanThucTe = idx + 1; 
            });
            
            // Vì mảng đã được sắp xếp sẵn mới nhất lên đầu ở bước 1, chúng ta lặp render trực tiếp ra giao diện luôn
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

                // 🛠️ ĐÃ SỬA: Chuẩn hóa class hệ thống dòng timeline và sử dụng UIButton tạo nút xóa chung dùng class .ui-btn-delete-circle
                rowDiv.innerHTML = `
                    <div class="renewal-item-header">
                        <!-- Hiển thị số lần thực tế đã băm ngược: Mới nhất = Lần 1 -->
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
                            ${UIButton.deleteCircle(`btn-del-ls-${item.hoaDon}`, 'Xóa giao dịch lỗi')}
                        </div>
                    </div>
                `;

                // 🛠️ ĐÃ SỬA: Đẩy khối append vào DOM trước, sau đó dùng UIButton gán chức năng click xóa cực kỳ an toàn
                hC.appendChild(rowDiv);

                UIButton.setupDeleteEvent(`btn-del-ls-${item.hoaDon}`, () => {
                    this.xoaGiaoDichLoiByHoaDon(item.hoaDon, item.soLanGiaHanThucTe, rowDiv, item.adminName);
                });
            });
        }).catch(err => { console.error("Lỗi:", err); tC.innerText = `📜 Lịch Sử Gia Hạn: ${gid}`; hC.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không thể kết nối dữ liệu.</div>'; });
    },




    xoaGiaoDichLoiByHoaDon(hoaDon, lanGiaHan, elementDiv, adminName) {
        const role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        if (role !== "MASTER" && role !== "MANAGER") return typeof NotiModule !== 'undefined' ? NotiModule.show("Từ chối quyền xóa!", "error") : alert("Từ chối quyền xóa!");
        if (!hoaDon) return alert("Giao dịch không có mã hóa đơn!");
        if (!confirm(`Bạn có chắc chắn muốn xóa lịch sử giao dịch [Lần ${lanGiaHan}] không?`)) return;

        elementDiv.style.opacity = "0.4"; elementDiv.style.pointerEvents = "none"; const cfg = this.getFBConfig();
        const titleText = document.getElementById('renewal-history-title').innerText;
        const match = titleText.match(/\(([^)]+)\)/); const gid = match ? match[1] : null;

        // 🌟 LUỒNG XÓA ĐỒNG BỘ: Xóa song song hóa đơn ở cả nhánh dòng tiền và nhánh lịch sử nhóm
        Promise.all([
            fetch(`${cfg.url}/thuchi/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" }),
            gid ? fetch(`${cfg.url}/r199k_members/${gid}/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" }) : Promise.resolve()
        ])
        .then(() => {
            if (typeof ThuChiModule !== "undefined" && typeof ThuChiModule.taiHoatDongHomNay === 'function') ThuChiModule.taiHoatDongHomNay();
            if (typeof R199kModule !== "undefined" && typeof R199kModule.refreshRenewList === 'function') R199kModule.refreshRenewList();
            NotiModule.show("Đã xóa giao dịch rác thành công!", "success"); elementDiv.remove();
            
            const container = document.getElementById('renewal-history-list');
            if (container && container.children.length === 0) container.innerHTML = '<div class="renewal-empty"><div data-emoji="warning"></div>Không còn lịch sử gia hạn nào.</div>';
        })
        .catch(err => { elementDiv.style.opacity = "1"; elementDiv.style.pointerEvents = "auto"; alert("Lỗi mạng xóa thất bại!"); });
    },


    xoaKhachHangR199kNeuCần(gid, hoaDon) {
        if (!gid) return; const cfg = this.getFBConfig();
        fetch(`${cfg.url}/r199k_members/${gid}.json${cfg.key ? '?auth='+cfg.key : ''}`)
        .then(r => r.json()).then(res => {
            // 🌟 LUỒNG ĐỒNG BỘ CACHE NGẦM: Tìm và xóa phần tử lỗi trong LocalStorage của máy
            const cacheKey = 'r199k_members_cache';
            let localData = []; try { localData = JSON.parse(localStorage.getItem(cacheKey)) || []; } catch(e) { localData = []; }

            if (!res || Object.keys(res).length === 0) {
                // Nếu trên Firebase không còn hóa đơn nào -> Xóa trắng node GID trên Server
                fetch(`${cfg.url}/r199k_members/${gid}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" })
                .then(() => {
                    // Đồng thời xóa sổ khách hàng này khỏi bộ nhớ lưu ngầm LocalStorage
                    localData = localData.filter(item => item.gid !== gid);
                    localStorage.setItem(cacheKey, JSON.stringify(localData));
                    if (typeof R199kModule !== "undefined") R199kModule.taiDanhSachThanhVienTheoUser();
                });
            } else if (res[hoaDon]) {
                // Nếu vẫn còn các lần gia hạn cũ -> Chỉ xóa hóa đơn lỗi hiện tại trên Server
                fetch(`${cfg.url}/r199k_members/${gid}/${hoaDon}.json${cfg.key ? '?auth='+cfg.key : ''}`, { method: "DELETE" })
                .then(() => {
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