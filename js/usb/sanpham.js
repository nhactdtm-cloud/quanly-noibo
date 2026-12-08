// DANH SÁCH SẢN PHẨM - thêm hoặc sửa tại đây. Nạp SAU usb.js
const SAN_PHAM = [
    { ten: 'USB 32GB', gia: 250000, gram: 500 },   // 0,5 kg
    // { ten: 'USB 64GB', gia: 0, gram: 0 },        // bỏ // và điền giá, khối lượng thật
];

(() => {
    const el = id => document.getElementById(id);
    const product = el('u-product'), qty = el('u-qty');
    if (!product || !qty) return;

    // Danh sách gợi ý cho ô Sản Phẩm
    const list = document.createElement('datalist');
    list.id = 'u-ds-sp';
    SAN_PHAM.forEach(sp => list.appendChild(new Option(sp.gia.toLocaleString('vi-VN') + 'đ', sp.ten)));
    product.parentElement.appendChild(list);
    product.setAttribute('list', list.id);
    product.setAttribute('autocomplete', 'off');

    // Chọn sản phẩm hoặc đổi số lượng thì tự tính tiền và khối lượng
    const tinh = () => {
        const name = product.value.trim().toLowerCase();
        const sp = SAN_PHAM.find(s => s.ten.toLowerCase() === name);
        if (!sp) return; // sản phẩm khác: tự nhập tay
        const n = Math.max(Number(qty.value) || 1, 1);
        el('u-total').value = sp.gia * n;
        el('u-weight').value = sp.gram * n;
    };
    product.addEventListener('input', tinh);
    qty.addEventListener('input', tinh);
})();