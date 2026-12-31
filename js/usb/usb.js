// TRANG BÁN USB - tự chèn nút menu và trang vào index.html
const UsbModule = {
    // Link Firebase Realtime Database (không có dấu / ở cuối)
    API_URL: FirebaseConfig.URL,

    // ===== ĐỊA CHỈ 2 CẤP (từ 01/07/2025: Tỉnh/Thành → Phường/Xã) =====
    ADDRESS_URL: 'https://provinces.open-api.vn/api/v2/?depth=2',
    provinces: [],
    provinceJob: null,

    loadProvinces() {
        return this.provinceJob || (this.provinceJob = fetch(this.ADDRESS_URL)
            .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(list => {
                this.provinces = list;
                const sel = document.getElementById('u-province');
                this.fill(sel, list.map(p => p.name), 'Chọn Tỉnh / Thành phố');
            })
            .catch(() => {
                this.provinceJob = null; // lần sau thử lại
                this.notify('Không tải được danh sách tỉnh/phường, hãy ghi đủ địa chỉ vào ô số nhà', 'error');
            }));
    },

    // Đổ danh sách vào ô chọn; "Phường Việt Trì" hiện là "Việt Trì (Phường)" để gõ tên là nhảy tới
    fill(sel, names, placeholder) {
        const label = n => n.replace(/^(Thành phố|Tỉnh|Phường|Xã|Đặc khu) (.+)$/, '$2 ($1)');
        sel.length = 0;
        sel.add(new Option(placeholder, ''));
        [...names].sort((a, b) => label(a).localeCompare(label(b), 'vi'))
            .forEach(n => sel.add(new Option(label(n), n)));
        sel.disabled = !names.length;
    },

    fillWards(province) {
        const p = this.provinces.find(x => x.name === province);
        this.fill(document.getElementById('u-ward'), p ? p.wards.map(w => w.name) : [], 'Chọn Phường / Xã');
    },

    // Chọn sẵn giá trị của đơn cũ, kể cả khi danh sách đã đổi tên
    pick(id, value) {
        const sel = document.getElementById(id);
        if (value && ![...sel.options].some(o => o.value === value)) sel.add(new Option(value, value));
        sel.value = value || '';
        if (value) sel.disabled = false;
    },

    // Lưu / sửa / xóa / tải đơn trên Firebase, nhánh usb_orders
    async api(data) {
        const send = async (path, options) => {
            const res = await fetch(`${this.API_URL}/${path}.json`, options);
            if (!res.ok) throw new Error(res.status);
            return res.json();
        };

        if (data.action === 'list') {
            const all = await send('usb_orders');
            return { orders: Object.values(all || {}).sort((a, b) => b.time - a.time) };
        }
        if (data.action === 'delete') {
            await send(`usb_orders/${data.id}`, { method: 'DELETE' });
            return {};
        }
        // add và update: ghi theo mã đơn, trùng mã thì ghi đè
        await send(`usb_orders/${data.order.id}`, { method: 'PUT', body: JSON.stringify(data.order) });
        return { updated: true };
    },

    init() {
        const menu = document.querySelector('.sb .menu');
        const main = document.querySelector('.main');

        menu.insertAdjacentHTML('beforeend',
            '<button class="m-btn" id="btn-u" title="Bán USB" aria-label="Bán USB"><span data-icon="usb"></span>BÁN HÀNG</button>');
        if (typeof renderIcons === 'function') renderIcons();

        main.insertAdjacentHTML('beforeend', `
        <div id="p-u" class="page">
            <h2>Đơn Hàng USB</h2>
            <div class="thuchi-workspace">
                <div class="usb-card">
                    <div class="gr usb-full" style="position: relative;"><label>Tìm Đơn Hàng</label><span class="input-icon-emoji" data-emoji="tim-kiem"></span><input type="search" id="u-search" name="u-search-x" autocomplete="off" style="padding-left: 35px !important;" placeholder="Nhập mã đơn, tên hoặc SĐT để tìm..."></div>
                    <div class="gr"><label>Tên Khách Hàng</label><input id="u-name" name="u-name-x" readonly onfocus="this.removeAttribute('readonly')" type="text" autocomplete="off" placeholder="Nhập họ và tên..."></div>
                    <div class="gr"><label>Số Điện Thoại</label><input id="u-phone" type="tel" autocomplete="off" placeholder="09xxxxxxxx"></div>
                    <div class="gr"><label>Tỉnh / Thành Phố</label><select id="u-province" disabled><option value="">Đang tải...</option></select></div>
                    <div class="gr"><label>Phường / Xã</label><select id="u-ward" disabled><option value="">Chọn Phường / Xã</option></select></div>
                    <div class="gr usb-full"><label>Số Nhà, Đường, Thôn / Xóm</label><input id="u-address" type="text" autocomplete="off" placeholder="Vd: Số 12, đường Trần Phú"></div>
                    <div class="gr usb-w1"><label>Số Lượng</label><input id="u-qty" type="number" inputmode="numeric" min="1" value="1"></div>
                    <div class="gr usb-w2"><label>Sản Phẩm</label><input id="u-product" type="text" placeholder="Vd: USB 32GB"></div>
                    <div class="gr usb-w2"><label>Tổng Tiền (VND)</label><input id="u-total" type="number" inputmode="numeric" placeholder="0"></div>
                    <div class="gr usb-w1"><label>Khối Lượng (gram)</label><input id="u-weight" type="number" inputmode="numeric" placeholder="0"></div>
                    <div class="usb-actions usb-full">
                        <button class="ui-btn-print" id="u-cancel" type="button" style="display: none !important;">✖ HỦY </button>
                        <button class="btn-sm" id="u-save">TẠO ĐƠN HÀNG</button>
                    </div>
                </div>
                <div class="thuchi-workspace-right">
                    <div class="quick-history">
                        <div class="stat-box-header">
                            <div class="stat-box-title"><span data-icon="hang-hoa"></span><span class="usb-hide-m">DANH SÁCH </span>ĐƠN HÀNG</div>
                            <select id="u-range" class="stat-filter-select">
                                <option value="today" selected>Hôm nay</option>
                                <option value="30days">30 ngày qua</option>
                                <option value="all">Tất cả thời gian</option>
                                <option value="custom">Chọn khoảng ngày...</option>
                            </select>
                        </div>
                        <div id="u-custom" class="custom-date-range">
                            <input type="date" id="u-from" class="stat-filter-select custom-date-input">
                            <span class="custom-date-sep">→</span>
                            <input type="date" id="u-to" class="stat-filter-select custom-date-input">
                        </div>
                        <div id="u-rows"></div>
                        <div class="helper-text">Bấm mã để sao chép, bấm vào đơn để xem chi tiết.</div>
                    </div>
                </div>
            </div>
        </div>`);

        // Chuyển trang
        menu.parentElement.addEventListener('click', (e) => {
            const btn = e.target.closest('.m-btn');
            if (!btn || btn.id === 'btn-logout') return;
            if (btn.id === 'btn-u') {
                document.querySelectorAll('.page, .menu .m-btn').forEach(el => el.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById('p-u').classList.add('active');
                this.loadProvinces();
                this.load();
            } else {
                document.getElementById('p-u').classList.remove('active');
                document.getElementById('btn-u').classList.remove('active');
            }
        });

        document.getElementById('u-save').onclick = () => this.save();
        document.getElementById('u-province').onchange = e => this.fillWards(e.target.value);

        // Bộ lọc thời gian của danh sách
        const refresh = () => {
            document.getElementById('u-custom').classList.toggle('is-open', this.val('u-range') === 'custom');
            this.render();
        };
        ['u-range', 'u-from', 'u-to'].forEach(id => document.getElementById(id).addEventListener('change', refresh));

        // Gõ tới đâu lọc tới đó, Enter mở đơn đầu tiên tìm thấy
        const search = document.getElementById('u-search');
        search.addEventListener('input', () => {
            this.render();
            const code = search.value.trim().toUpperCase();
            const exact = this.orders.find(o => o.id.toUpperCase() === code);
            if (exact) this.edit(exact);            // đủ mã đơn: nạp vào form
            else if (this.editing) this.clearForm(); // đổi/xóa mã: thoát chế độ sửa
        });
        document.getElementById('u-cancel').onclick = () => { this.clearForm(); search.value = ''; this.render(); };
        search.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || !search.value.trim()) return;
            const found = this.filter();
            if (found.length === 1) this.edit(found[0]);
            else if (found.length) this.notify('Có nhiều đơn, hãy bấm chọn trong danh sách', 'error');
            else this.notify('Không tìm thấy đơn hàng', 'error');
        });
    },

    editing: null, // đơn đang sửa (null = tạo mới)
    fields: ['name', 'phone', 'address', 'product', 'qty', 'total', 'weight'],

    setMode(order) {
        this.editing = order;
        document.getElementById('u-save').textContent = order ? ' CẬP NHẬT ĐƠN ' + order.id : 'TẠO ĐƠN HÀNG';
        document.getElementById('u-cancel').style.setProperty('display', order ? 'inline-flex' : 'none', 'important');
    },

    async edit(o) {
        this.fields.forEach(f => document.getElementById('u-' + f).value = o[f]);
        // đơn mới: ô số nhà chỉ chứa phần đường; đơn cũ: giữ nguyên địa chỉ đầy đủ
        if (o.province) document.getElementById('u-address').value = o.street || '';
        this.setMode(o);
        const save = document.getElementById('u-save');
        save.disabled = true; // chờ nạp xong tỉnh/phường mới cho lưu
        await this.loadProvinces();
        save.disabled = false;
        if (this.editing !== o) return; // đã chuyển sang đơn khác
        this.pick('u-province', o.province);
        this.fillWards(o.province);
        this.pick('u-ward', o.ward);
    },

    clearForm() {
        this.fields.forEach(f => document.getElementById('u-' + f).value = f === 'qty' ? 1 : '');
        document.getElementById('u-province').value = '';
        this.fillWards('');
        this.setMode(null);
    },

    val(id) { return document.getElementById(id).value.trim(); },

    message(text) {
        document.getElementById('u-rows').textContent = text;
    },

    async save() {
        const province = this.val('u-province');
        const ward = this.val('u-ward');
        const street = this.val('u-address');
        const order = {
            name: this.val('u-name'),
            phone: this.val('u-phone').replace(/[\s.\-]/g, ''),
            // address là chuỗi đầy đủ, dùng để hiển thị, in và sao chép
            address: [street, ward, province].filter(Boolean).join(', '),
            street, ward, province,
            product: this.val('u-product'),
            qty: Number(this.val('u-qty')),
            total: Number(this.val('u-total')),
            weight: Number(this.val('u-weight')),
            // đang sửa thì giữ nguyên mã và thời gian cũ
            time: this.editing ? this.editing.time : Date.now(),
            id: this.editing ? this.editing.id : 'USB' + Date.now().toString(36).toUpperCase()
        };
        if (!order.name || !street || !order.product) return alert('Vui lòng nhập đủ tên, số nhà/thôn xóm và sản phẩm.');
        // Đơn cũ chưa tách địa chỉ, hoặc không tải được danh sách, thì không bắt buộc chọn
        const mustPick = this.provinces.length && (!this.editing || this.editing.province || province);
        if (mustPick && (!province || !ward)) return alert('Vui lòng chọn Tỉnh/Thành và Phường/Xã.');
        if (!/^0\d{9}$/.test(order.phone)) return alert('Số điện thoại phải gồm 10 số, bắt đầu bằng 0.');
        if (!(order.qty >= 1) || !(order.total > 0)) return alert('Kiểm tra lại số lượng và tổng tiền.');
        if (!(order.weight > 0)) return alert('Vui lòng nhập khối lượng.');
        if (!this.API_URL) return alert('Chưa dán link vào API_URL trong usb.js');

        const btn = document.getElementById('u-save');
        btn.disabled = true; // chống bấm 2 lần
        try {
            const isEdit = !!this.editing;
            const out = await this.api({ action: isEdit ? 'update' : 'add', order });
            if (isEdit && !out.updated) throw new Error('Apps Script chưa triển khai phiên bản mới');
            this.clearForm();
            document.getElementById('u-search').value = '';
            this.notify((isEdit ? 'Đã cập nhật đơn ' : 'Đã tạo đơn ') + order.id, 'success');
            await this.load();
        } catch (err) {
            alert('Không lưu được đơn (lỗi ' + err.message + ').');
        } finally {
            btn.disabled = false;
        }
    },

    // Bảng chi tiết: dùng chung giao diện detail.css và UIButton của trang THU CHI
    rows(o) {
        return [['Mã Đơn', o.id], ['Thời Gian', new Date(o.time).toLocaleString('vi-VN')],
            ['Khách Hàng', o.name], ['Số Điện Thoại', o.phone], ['Địa Chỉ', o.address],
            ['Sản Phẩm', o.product], ['Số Lượng', o.qty], ['Khối Lượng', o.weight + 'g'],
            ['Số Tiền', o.total.toLocaleString('vi-VN') + 'đ']];
    },

    // Chặn mã lạ trong dữ liệu khách nhập
    safe(v) {
        const d = document.createElement('div');
        d.textContent = v;
        return d.innerHTML;
    },

    rowsHTML(o) {
        return this.rows(o).map(([label, value]) =>
            `<div class="detail-row"><span class="detail-label">${label}:</span><span class="detail-value">${this.safe(value)}</span></div>`).join('');
    },

    notify(text, type) {
        if (typeof NotiModule !== 'undefined') NotiModule.show(text, type);
        else alert(text);
    },

    detail(o) {
        document.getElementById('usbModal')?.remove();
        const modal = document.createElement('div');
        modal.id = 'usbModal';
        modal.className = 'detail-modal active';
        modal.innerHTML = `<div class="detail-content">
            ${UIButton.closeModal('usbModalClose')}
            <h3>Chi Tiết Đơn Hàng</h3>
            <div>${this.rowsHTML(o)}</div>
            <div class="detail-actions-area">
                <button class="ui-btn-print" id="usb-edit" title="Sửa đơn"><span data-icon="chinh-sua"></span></button>
                <button class="ui-btn-print" id="usb-copy" title="Sao chép thông tin gửi hàng"><span data-icon="sao-chep"></span></button>
                <button class="ui-btn-print" id="usb-print"><span data-emoji="may-in"></span> IN HÓA ĐƠN</button>
                ${UIButton.deleteCircle('usb-del', 'Xóa đơn')}
            </div>
        </div>`;
        document.body.appendChild(modal);
        if (typeof renderIcons === 'function') renderIcons();
        const modalCode = modal.querySelector('.detail-value');
        modalCode.classList.add('usb-code');
        modalCode.title = 'Bấm để sao chép mã';
        modalCode.onclick = () => ThuChiModule.saoChepMa(o.id);
        UIButton.setupCloseEvent('usbModalClose', 'usbModal');
        UIButton.setupDeleteEvent('usb-del', () => this.remove(o));
        document.getElementById('usb-edit').onclick = () => {
            modal.remove();
            document.getElementById('u-search').value = o.id;
            this.render();
            this.edit(o);
        };
        document.getElementById('usb-print').onclick = () => this.print(o);
        document.getElementById('usb-copy').onclick = async () => {
            await navigator.clipboard.writeText(`${o.name} - ${o.phone}\n${o.address}\n${o.product} x${o.qty}: ${o.total.toLocaleString('vi-VN')}đ - ${o.weight}g`);
            this.notify('Đã sao chép thông tin gửi hàng', 'success');
        };
    },

    async remove(o) {
        const role = (localStorage.getItem('loggedRole') || '').trim().toUpperCase();
        if (role !== 'MASTER' && role !== 'MANAGER') return this.notify('Tài khoản STAFF không có quyền XÓA!', 'error');
        if (!confirm(`Bạn có chắc chắn muốn xóa đơn ${o.id}?`)) return;
        try {
            await this.api({ action: 'delete', id: o.id });
            document.getElementById('usbModal')?.remove();
            this.notify('Đã xóa đơn ' + o.id, 'success');
            if (this.editing?.id === o.id) {
                this.clearForm();
                document.getElementById('u-search').value = '';
            }
            this.load();
        } catch (err) {
            this.notify('Không xóa được: ' + err.message, 'error');
        }
    },

    print(o) {
        const w = window.open('', '_blank', 'width=800,height=600');
        if (!w) return this.notify('Trình duyệt đang chặn cửa sổ in', 'error');
        w.document.write(`<html><head><title>${this.safe(o.id)}</title><style>
            body { font-family: Arial, sans-serif; max-width: 500px; margin: 30px auto; }
            h3 { text-align: center; }
            .detail-row { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px dashed #ccc; font-size: 14px; }
            .detail-value { font-weight: bold; text-align: right; }
        </style></head><body><h3>HÓA ĐƠN BÁN HÀNG</h3>${this.rowsHTML(o)}</body></html>`);
        w.document.close();
        w.focus();
        w.print();
    },

    orders: [],

    // Bỏ dấu tiếng Việt để gõ "huyen" vẫn ra "Huyền"
    plain(v) {
        return String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    },

    filter() {
        const q = this.plain(this.val('u-search'));
        // Đang tìm kiếm: tìm trong tất cả đơn, không bị giới hạn theo ngày
        if (q) return this.orders.filter(o => this.plain(`${o.id} ${o.name} ${o.phone}`).includes(q));

        const range = this.val('u-range');
        if (range === 'all') return this.orders;

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let from = 0, to = Infinity;
        if (range === 'today') from = today.getTime();
        else if (range === '30days') from = today.getTime() - 30 * 86400000;
        else {
            const f = this.val('u-from'), t = this.val('u-to');
            if (f) from = new Date(f + 'T00:00:00').getTime();
            if (t) to = new Date(t + 'T23:59:59.999').getTime();
        }
        return this.orders.filter(o => o.time >= from && o.time <= to);
    },

    async load() {
        if (!this.API_URL) return this.message('Chưa cấu hình API_URL.');
        try {
            this.orders = (await this.api({ action: 'list' })).orders;
            this.render();
        } catch (err) {
            this.message('Không tải được đơn hàng (lỗi ' + err.message + ').');
        }
    },

    render() {
        const all = this.filter();             // toàn bộ đơn trong khoảng thời gian đang chọn
        const list = all.slice(0, 50);
        document.querySelector('#p-u .helper-text').textContent =
            `Tổng ${all.length} đơn, đang hiện ${list.length}. Bấm mã để sao chép, bấm vào đơn để xem chi tiết.`;
        if (!list.length) return this.message(this.orders.length ? ' Không tìm thấy đơn phù hợp.' : '📭 Chưa có đơn hàng.');

        const box = document.getElementById('u-rows');
        box.textContent = '';
        list.forEach((o, i) => {
            const lines = [
                `${o.name} - ${o.phone}`,
                o.address,
                `${o.product} x${o.qty}: ${o.total.toLocaleString('vi-VN')}đ - ${o.weight}g`
            ];
            const item = document.createElement('div');
            item.className = 'usb-item';
            [o.id, ...lines, new Date(o.time).toLocaleString('vi-VN')].forEach(t => {
                const row = document.createElement('div');
                row.textContent = t; // textContent: an toàn, không chạy mã lạ
                item.appendChild(row);
            });
            item.onclick = () => this.detail(o);

            const code = item.firstChild;
            code.className = 'usb-code';
            code.title = 'Bấm để sao chép mã';
            code.onclick = e => { e.stopPropagation(); ThuChiModule.saoChepMa(o.id); };

            // Số thứ tự trong khoảng đang chọn: đơn mới nhất = tổng số đơn của khoảng đó
            const no = document.createElement('span');
            no.className = 'usb-no';
            no.textContent = '#' + (all.length - i);
            code.prepend(no);

            box.appendChild(item);
        });
    }
};

UsbModule.init();