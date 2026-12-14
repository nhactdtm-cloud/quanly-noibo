const NotiModule = {
    icons: {
        success: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        error: '<path d="M7 7l10 10M17 7L7 17"/>',
        info: '<path d="M12 11v7M12 6.5v.01"/>'
    },
    titles: { success: 'Thành công', error: 'Lỗi hệ thống', info: 'Thông báo' },

    show: function(message, type = 'info') {
        if (!this.icons[type]) type = 'info';

        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `toast-item ${type}`;
        toast.innerHTML = `
            <div class="toast-icon"><svg viewBox="0 0 24 24">${this.icons[type]}</svg></div>
            <div class="toast-body">
                <div class="toast-title">${this.titles[type]}</div>
                <div class="toast-message">${message}</div>
            </div>
            ${UIButton.closeToast()}
            <div class="toast-progress"></div>
        `;
        container.appendChild(toast);
        UIButton.setupToastCloseEvent(toast);

        // Thanh thời gian chạy hết thì tự đóng (rê chuột vào sẽ tạm dừng)
        toast.querySelector('.toast-progress').addEventListener('animationend', () => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 350);
        });
    }
};