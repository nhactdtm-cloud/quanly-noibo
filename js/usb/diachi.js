// Gợi ý địa chỉ bằng Photon (dữ liệu © OpenStreetMap). Nạp SAU usb.js
(() => {
    const input = document.getElementById('u-address');
    if (!input) return;
    const box = document.createElement('div');
    box.style.cssText = 'display:none;position:absolute;left:0;right:0;top:100%;z-index:20;background:#fff;border:1px solid #e4e4e7;border-radius:10px;max-height:220px;overflow-y:auto;font-size:13px';
    input.parentElement.style.position = 'relative';
    input.parentElement.appendChild(box);
    const hide = () => box.style.display = 'none';
    let timer, last = 0;

    input.addEventListener('input', () => {
        clearTimeout(timer);
        const turn = ++last; // bỏ qua kết quả cũ trả về muộn
        const q = input.value.trim();
        if (q.length < 4) return hide();
        timer = setTimeout(async () => {     // chờ ngừng gõ rồi mới hỏi
            try {
                const res = await fetch(`https://photon.komoot.io/api/?limit=8&bbox=102.1,8.2,109.5,23.4&q=${encodeURIComponent(q)}`);
                if (!res.ok) return hide();
                const data = await res.json();
                if (turn !== last) return;
                const list = data.features.map(f => f.properties)
                    .filter(p => p.countrycode === 'VN')
                    .map(p => [...new Set([[p.housenumber, p.street].filter(Boolean).join(' '),
                        p.name, p.locality, p.district, p.city, p.county, p.state].filter(Boolean))].join(', '));
                box.textContent = '';
                [...new Set(list)].forEach(text => {
                    const item = document.createElement('div');
                    item.textContent = text;
                    item.style.cssText = 'padding:10px 12px;cursor:pointer;border-bottom:1px solid #f0f2f5';
                    item.onmousedown = e => { e.preventDefault(); input.value = text; hide(); };
                    box.appendChild(item);
                });
                box.style.display = list.length ? 'block' : 'none';
            } catch (e) { hide(); } // mất mạng thì vẫn nhập tay bình thường
        }, 600);
    });
    input.addEventListener('blur', () => { last++; clearTimeout(timer); setTimeout(hide, 150); });
})();