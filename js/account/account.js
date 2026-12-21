const AccountModule = {
    mode: 'password',

    url(user) {
        return `${FirebaseConfig.URL.replace(/\/$/, '')}/noi_bo/${user}.json`;
    },

    async request(user, method = 'GET', body) {
        const res = await fetch(this.url(user), { method, body: body && JSON.stringify(body) });
        if (!res.ok) throw new Error('Máy chủ từ chối yêu cầu (' + res.status + ')');
        return res.json();
    },

    init() {
        // Chèn 2 nút vào hộp thoại Đăng xuất, ngay dưới nút "Đăng xuất"
        document.querySelector('#lo-ov .lo-act').insertAdjacentHTML('beforeend', `
            <button type="button" class="lo-btn acc-lo" id="btn-acc-password">Đổi mật khẩu</button>
            <button type="button" class="lo-btn acc-lo" id="btn-acc-create" hidden>Tạo tài khoản</button>`);

        document.body.insertAdjacentHTML('beforeend', `
            <dialog id="acc-dlg" aria-labelledby="acc-title">
                <form id="acc-form" novalidate>
                    <h3 id="acc-title"></h3>
                    <div class="acc-field" data-for="create">
                        <label for="acc-user">Tài khoản mới</label>
                        <input id="acc-user" autocomplete="off" autocapitalize="none" placeholder="vd: lan">
                    </div>
                    <div class="acc-field" data-for="create">
                        <label for="acc-role">Vai trò</label>
                        <select id="acc-role">
                            <option value="STAFF">STAFF</option>
                            <option value="MANAGER">MANAGER</option>
                        </select>
                    </div>
                    <div class="acc-field">
                        <label for="acc-current" id="acc-current-label"></label>
                        <input type="password" id="acc-current" autocomplete="current-password">
                    </div>
                    <div class="acc-field">
                        <label for="acc-new">Mật khẩu mới (ít nhất 6 ký tự)</label>
                        <input type="password" id="acc-new" autocomplete="new-password">
                    </div>
                    <div class="acc-field">
                        <label for="acc-again">Nhập lại mật khẩu mới</label>
                        <input type="password" id="acc-again" autocomplete="new-password">
                    </div>
                    <p id="acc-error" role="alert"></p>
                    <div class="acc-actions">
                        <button type="button" id="acc-cancel">Đóng</button>
                        <button type="submit" id="acc-save"></button>
                    </div>
                </form>
            </dialog>`);

        document.getElementById('btn-acc-create').addEventListener('click', () => { UserModule.closeLogoutConfirm(); this.open('create'); });
        document.getElementById('btn-acc-password').addEventListener('click', () => { UserModule.closeLogoutConfirm(); this.open('password'); });
        document.getElementById('acc-cancel').addEventListener('click', () => this.close());
        document.getElementById('acc-form').addEventListener('submit', e => { e.preventDefault(); this.save(); });

        // Cập nhật nút theo vai trò mỗi lần đăng nhập hoặc tải lại trang
        const original = UserModule.applyRoleRestrictions;
        UserModule.applyRoleRestrictions = function () {
            original.apply(this, arguments);
            document.getElementById('btn-acc-create').hidden = this.uRole !== 'MASTER';
        };
    },

    open(mode) {
        if (mode === 'create' && UserModule.uRole !== 'MASTER') return;
        this.mode = mode;
        const create = mode === 'create';
        document.getElementById('acc-form').reset();
        document.getElementById('acc-error').textContent = '';
        document.getElementById('acc-title').textContent = create ? 'Tạo tài khoản' : 'Đổi mật khẩu';
        document.getElementById('acc-current-label').textContent = create ? 'Mật khẩu MASTER của bạn' : 'Mật khẩu hiện tại';
        document.getElementById('acc-save').textContent = create ? 'Tạo tài khoản' : 'Đổi mật khẩu';
        document.querySelectorAll('[data-for="create"]').forEach(el => el.hidden = !create);
        document.getElementById('acc-dlg').showModal();
    },

    close() {
        document.getElementById('acc-dlg').close();
    },

    async save() {
        const val = id => document.getElementById(id).value.trim();
        const error = msg => document.getElementById('acc-error').textContent = msg;
        const button = document.getElementById('acc-save');
        const me = UserModule.uName.toLowerCase();
        const current = val('acc-current'), pass = val('acc-new');
        const user = val('acc-user').toLowerCase(), role = val('acc-role');
        const create = this.mode === 'create';

        error('');
        if (create && !/^[a-z0-9_]{2,20}$/.test(user)) return error('Tài khoản gồm 2–20 ký tự: a–z, 0–9 hoặc _');
        if (!current) return error('Hãy nhập mật khẩu hiện tại của bạn.');
        if (pass.length < 6) return error('Mật khẩu mới cần ít nhất 6 ký tự.');
        if (pass !== val('acc-again')) return error('Hai mật khẩu mới không khớp.');

        button.disabled = true;
        try {
            // Đọc lại từ Firebase, không tin vai trò lưu trong localStorage
            const account = await this.request(me);
            if (!account || account.password_hash !== current) return error('Mật khẩu hiện tại không đúng.');

            if (create) {
                if (String(account.role).toUpperCase() !== 'MASTER') return error('Chỉ MASTER được tạo tài khoản.');
                if (await this.request(user)) return error('Tài khoản này đã tồn tại.');
                await this.request(user, 'PUT', { password_hash: pass, role });
            } else {
                await this.request(me, 'PATCH', { password_hash: pass });
            }
            this.close();
            NotiModule.show(create ? `Đã tạo tài khoản ${user}` : 'Đã đổi mật khẩu', 'success');
        } catch (e) {
            error('Không lưu được: ' + e.message);
        } finally {
            button.disabled = false;
        }
    }
};

AccountModule.init();