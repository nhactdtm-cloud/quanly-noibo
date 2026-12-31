// Gợi ý địa chỉ 2 cấp (34 tỉnh/thành, từ 01/07/2025). Nạp SAU usb.js
// Tên phường/xã, tỉnh: provinces.open-api.vn (v2). Tên đường: Photon (© OpenStreetMap)
(() => {
    const input = document.getElementById('u-address');
    if (!input) return;
    const box = document.createElement('div');
    box.style.cssText = 'display:none;position:absolute;left:0;right:0;top:100%;z-index:20;background:#fff;color:#18181b;border:1px solid #e4e4e7;border-radius:10px;max-height:260px;overflow-y:auto;font-size:13px';
    input.parentElement.style.position = 'relative';
    input.parentElement.appendChild(box);
    const hide = () => box.style.display = 'none';

    // bỏ dấu, bỏ chữ "phường/xã/tỉnh/thành phố" để so khớp
    const key = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd').toLowerCase()
        .replace(/[^a-z0-9/]+/g, ' ')
        .replace(/\b(thanh pho|tinh|tp|phuong|xa|thi tran|dac khu)\b/g, ' ')
        .replace(/\s+/g, ' ').trim();

    // tỉnh cũ -> tỉnh mới (OpenStreetMap có thể còn tên cũ)
    const OLD = {};
    Object.entries({
        'Tuyên Quang': 'Hà Giang', 'Lào Cai': 'Yên Bái', 'Thái Nguyên': 'Bắc Kạn',
        'Phú Thọ': 'Vĩnh Phúc,Hòa Bình', 'Bắc Ninh': 'Bắc Giang', 'Hưng Yên': 'Thái Bình',
        'Hải Phòng': 'Hải Dương', 'Ninh Bình': 'Hà Nam,Nam Định', 'Quảng Trị': 'Quảng Bình',
        'Huế': 'Thừa Thiên Huế', 'Đà Nẵng': 'Quảng Nam', 'Quảng Ngãi': 'Kon Tum',
        'Gia Lai': 'Bình Định', 'Khánh Hòa': 'Ninh Thuận', 'Lâm Đồng': 'Đắk Nông,Bình Thuận',
        'Đắk Lắk': 'Phú Yên', 'Hồ Chí Minh': 'Bình Dương,Bà Rịa - Vũng Tàu',
        'Đồng Nai': 'Bình Phước', 'Tây Ninh': 'Long An', 'Cần Thơ': 'Sóc Trăng,Hậu Giang',
        'Vĩnh Long': 'Bến Tre,Trà Vinh', 'Đồng Tháp': 'Tiền Giang', 'Cà Mau': 'Bạc Liêu',
        'An Giang': 'Kiên Giang'
    }).forEach(([moi, cu]) => cu.split(',').forEach(c => OLD[key(c)] = key(moi)));

    let dataPromise;
    const loadData = () => dataPromise || (dataPromise =
        fetch('https://provinces.open-api.vn/api/v2/?depth=2')
            .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(list => list.map(p => ({
                name: p.name, k: key(p.name),
                wards: p.wards.map(w => ({ name: w.name, k: key(w.name) }))
            })))
            .catch(() => { dataPromise = null; return []; }));

    // Khớp phần CUỐI chuỗi đang gõ với "phường/xã + tỉnh" chính thức
    function matchWards(q, data) {
        const words = q.split(/[\s,]+/).filter(Boolean);
        for (let i = 0; i < words.length; i++) {
            const tail = key(words.slice(i).join(' '));
            if (tail.length < 4) break;
            const found = [];
            data.forEach(p => p.wards.forEach(w => {
                const full = `${w.k} ${p.k}`;
                if (full === tail || full.startsWith(tail))
                    found.push({ w, p, exact: tail === w.k || tail === full });
            }));
            if (!found.length) continue;
            const street = words.slice(0, i).join(' ')
                .replace(/\s*(phường|xã|p\.|x\.)$/i, '').trim();
            return found.sort((a, b) => b.exact - a.exact).slice(0, 6)
                .map(f => [street, f.w.name, f.p.name].filter(Boolean).join(', '));
        }
        return [];
    }

    // Chuẩn hóa kết quả Photon về tên hành chính mới
    function fromPhoton(f, data) {
        const t = f.properties;
        if (t.countrycode !== 'VN') return null;
        const keys = [t.state, t.city, t.county, t.name].map(key).filter(Boolean);
        const prov = keys.map(k => data.find(p => p.k === (OLD[k] || k))).find(Boolean);
        if (!prov) return null;
        const ward = [t.locality, t.district, t.city, t.county, t.name]
            .filter(s => s && !/^(quận|huyện|thị xã)\s/i.test(s))
            .map(s => prov.wards.find(w => w.k === key(s))).find(Boolean);
        const street = [t.housenumber, t.street].filter(Boolean).join(' ');
        const place = [ward && ward.k, prov.k].includes(key(t.name)) ? '' : t.name;
        if (!street && !place) return null;
        return [...new Set([place, street, ward && ward.name, prov.name].filter(Boolean))].join(', ');
    }

    function render(list) {
        box.textContent = '';
        [...new Set(list)].slice(0, 10).forEach(text => {
            const item = document.createElement('div');
            item.textContent = text;
            item.style.cssText = 'padding:10px 12px;cursor:pointer;border-bottom:1px solid #f0f2f5';
            item.onmousedown = e => { e.preventDefault(); input.value = text; hide(); };
            box.appendChild(item);
        });
        box.style.display = list.length ? 'block' : 'none';
    }

    let timer, last = 0, ctrl;
    input.addEventListener('focus', loadData);
    input.addEventListener('input', () => {
        clearTimeout(timer);
        if (ctrl) ctrl.abort();
        const turn = ++last;
        const q = input.value.trim().normalize('NFC');
        if (q.length < 4) return hide();
        timer = setTimeout(async () => {
            const data = await loadData();
            if (turn !== last) return;
            const official = matchWards(q, data);
            render(official); // hiện ngay, không chờ Photon
            try {
                ctrl = new AbortController();
                const res = await fetch(`https://photon.komoot.io/api/?limit=10&bbox=102.1,8.2,109.5,23.4&q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
                if (!res.ok) return;
                const json = await res.json();
                if (turn !== last) return;
                render([...official, ...json.features.map(f => fromPhoton(f, data)).filter(Boolean)]);
            } catch (e) { /* mất mạng/bị hủy: vẫn nhập tay bình thường */ }
        }, 500);
    });
    input.addEventListener('blur', () => { last++; clearTimeout(timer); setTimeout(hide, 150); });
})();