// ─── API helpers ────────────────────────────────────────────────────────────
const BASE = '';  // same origin; set to 'http://localhost:3000' for dev if needed

async function api(method, path, body) {
    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    const token = localStorage.getItem('token');
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
}

const get  = (path)        => api('GET',    path);
const post = (path, body)  => api('POST',   path, body);

// ─── App state ───────────────────────────────────────────────────────────────
const app = {
    currentView: 'home',
    vendors: [],
    selectedVendor: null,
    activeFilter: 'All',
    activeSort: 'distance',
    activeReviewFilter: 'All',
    cart: {},
    bookingStep: 1,
    bookingDate: 'Today',
    bookingTime: null,
    paymentMethod: 'UPI',
    selectedAddressType: 'Home',
    currentUser: null,
    currentOrder: null,
    orderHistory: [],

    profile: {
        notifications: { orderUpdates: true, delayAlerts: true, promotional: false },
        paymentMethods: [
            { type: 'upi', label: 'priya@okaxis', icon: 'fa-building-columns' },
            { type: 'card', label: 'HDFC ···· 4521', icon: 'fa-credit-card', brand: 'Visa' }
        ]
    },

    async init() {
        const token = localStorage.getItem('token');
        if (token) {
            try {
                this.currentUser = await get('/api/auth/me');
                await this.loadVendors();
                this.navigate('home');
            } catch {
                localStorage.removeItem('token');
                this.navigate('login');
            }
        } else {
            this.navigate('login');
        }
    },

    async loadVendors() {
        try {
            this.vendors = await get('/api/vendors');
        } catch (e) {
            this.showToast('Could not load vendors: ' + e.message, 'error');
        }
    },

    showToast(msg, type = 'info') {
        let el = document.getElementById('toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'toast';
            el.style.cssText = 'position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1F2937;color:white;padding:12px 20px;border-radius:10px;font-size:14px;z-index:9999;max-width:300px;text-align:center;transition:opacity 0.3s;';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.style.background = type === 'error' ? '#DC2626' : type === 'success' ? '#16A34A' : '#1F2937';
        el.style.opacity = '1';
        clearTimeout(el._t);
        el._t = setTimeout(() => el.style.opacity = '0', 3000);
    },

    showTooltip(id) {
        const el = document.getElementById(id);
        if (el) {
            el.classList.toggle('visible');
            setTimeout(() => el.classList.remove('visible'), 4000);
        }
    },

    setReviewFilter(f) {
        this.activeReviewFilter = f;
        const container = document.getElementById('reviews-container');
        const filterEls = document.querySelectorAll('.review-filter-chip');
        if (!container || !this.selectedVendor) return;
        const reviews = this.selectedVendor.reviewsList || [];
        const filtered = f === 'All' ? reviews : reviews.filter(r => r.service === f);
        container.innerHTML = filtered.length === 0
            ? '<p style="color:var(--text-secondary);font-size:14px;padding:8px 0;">No reviews for this service yet.</p>'
            : filtered.map(r => `
                <div class="review-card">
                    <div class="review-header">
                        <div class="reviewer-name">${r.name}</div>
                        <div class="review-service">${r.service}</div>
                    </div>
                    <div class="review-rating">
                        <i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i>
                        <i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i>
                    </div>
                    <p class="review-text">"${r.text}"</p>
                </div>`).join('');
        filterEls.forEach(el => el.classList.toggle('active', el.dataset.filter === f));
    },

    getCartTotal() {
        if (!this.selectedVendor) return 0;
        return (this.selectedVendor.serviceList || []).reduce((t, s) => {
            return t + (this.cart[s.id] || 0) * s.price;
        }, 0);
    },

    startBooking() {
        this.bookingStep = 1;
        this.bookingDate = 'Today';
        this.bookingTime = null;
        this.paymentMethod = 'UPI';
        this.navigate('checkout');
    },

    updateCart(serviceId, change) {
        if (!this.cart[serviceId]) this.cart[serviceId] = 0;
        this.cart[serviceId] = Math.max(0, this.cart[serviceId] + change);
        const qtyEl = document.getElementById(`qty-${serviceId}`);
        if (qtyEl) qtyEl.innerText = this.cart[serviceId];
        this.updateTotal();
    },

    updateTotal() {
        const total = this.getCartTotal();
        const totalEl = document.getElementById('cart-total-amount');
        const bookBtn = document.getElementById('book-now-btn');
        if (totalEl) totalEl.innerText = `₹${total}`;
        if (bookBtn) {
            bookBtn.style.opacity = total > 0 ? '1' : '0.5';
            bookBtn.style.pointerEvents = total > 0 ? 'auto' : 'none';
        }
        const checkoutSub = document.getElementById('checkout-subtotal');
        const checkoutEst = document.getElementById('checkout-est');
        const step1Next = document.getElementById('step1-next');
        if (checkoutSub) checkoutSub.innerText = `₹${total}`;
        if (checkoutEst) checkoutEst.innerText = total > 0 ? `₹${Math.floor(total * 0.9)} – ₹${Math.floor(total * 1.2)}` : '₹0';
        if (step1Next) {
            step1Next.style.opacity = total > 0 ? '1' : '0.5';
            step1Next.style.pointerEvents = total > 0 ? 'auto' : 'none';
        }
    },

    setFilter(filter) {
        this.activeFilter = filter;
        if (this.currentView === 'home') this.navigate('home');
    },

    setSort(sort) {
        this.activeSort = sort;
        if (this.currentView === 'home') this.navigate('home');
    },

    navigate(view, param = null) {
        this.currentView = view;
        const content = document.getElementById('app-content');
        const bottomNav = document.querySelector('.bottom-nav');

        if (['login', 'register', 'location', 'checkout', 'payment'].includes(view)) {
            bottomNav.style.display = 'none';
        } else {
            bottomNav.style.display = 'flex';
        }

        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        if (['home', 'orders', 'profile'].includes(view)) {
            const navBtn = document.querySelector(`.nav-item[onclick*="${view}"]`);
            if (navBtn) navBtn.classList.add('active');
        }

        if (view === 'login')          content.innerHTML = this.renderLogin();
        else if (view === 'register')  content.innerHTML = this.renderRegister();
        else if (view === 'location')  content.innerHTML = this.renderLocation();
        else if (view === 'home')      content.innerHTML = this.renderHome();
        else if (view === 'vendor') {
            this.selectedVendor = this.vendors.find(v => v.id === param);
            this.cart = {};
            content.innerHTML = this.renderVendor();
        }
        else if (view === 'checkout')      content.innerHTML = this.renderCheckout();
        else if (view === 'orders')        { content.innerHTML = '<div style="padding:40px;text-align:center;"><i class="fa-solid fa-spinner fa-spin" style="font-size:24px;color:var(--primary);"></i></div>'; this.loadOrders(); }
        else if (view === 'payment')       content.innerHTML = this.renderPayment();
        else if (view === 'garment-issue') content.innerHTML = this.renderGarmentIssue();
        else if (view === 'profile')       { content.innerHTML = '<div style="padding:40px;text-align:center;"><i class="fa-solid fa-spinner fa-spin" style="font-size:24px;color:var(--primary);"></i></div>'; this.loadProfile(); }
    },

    closeSheet() {
        document.getElementById('bottom-sheet')?.classList.remove('open');
    },

    // ── Auth ─────────────────────────────────────────────────────────────────
    async doLogin() {
        const email    = document.getElementById('login-email')?.value?.trim();
        const password = document.getElementById('login-password')?.value;
        const btn      = document.getElementById('login-btn');
        if (!email || !password) return this.showToast('Enter email and password', 'error');
        btn.disabled = true; btn.textContent = 'Signing in…';
        try {
            const data = await post('/api/auth/login', { email, password });
            localStorage.setItem('token', data.token);
            this.currentUser = data.user;
            await this.loadVendors();
            this.navigate('location');
        } catch (e) {
            this.showToast(e.message, 'error');
            btn.disabled = false; btn.textContent = 'Sign In';
        }
    },

    async doRegister() {
        const name     = document.getElementById('reg-name')?.value?.trim();
        const email    = document.getElementById('reg-email')?.value?.trim();
        const password = document.getElementById('reg-password')?.value;
        const phone    = document.getElementById('reg-phone')?.value?.trim();
        const btn      = document.getElementById('reg-btn');
        if (!name || !email || !password) return this.showToast('Fill all required fields', 'error');
        btn.disabled = true; btn.textContent = 'Creating account…';
        try {
            const data = await post('/api/auth/register', { name, email, password, phone });
            localStorage.setItem('token', data.token);
            this.currentUser = data.user;
            await this.loadVendors();
            this.navigate('location');
        } catch (e) {
            this.showToast(e.message, 'error');
            btn.disabled = false; btn.textContent = 'Create Account';
        }
    },

    doLogout() {
        localStorage.removeItem('token');
        this.currentUser = null;
        this.navigate('login');
    },

    // ── Orders ───────────────────────────────────────────────────────────────
    async loadOrders() {
        try {
            this.currentOrder = await get('/api/orders/active');
            this.orderHistory = await get('/api/orders');
            document.getElementById('app-content').innerHTML = this.renderOrders();
        } catch (e) {
            this.showToast('Could not load orders: ' + e.message, 'error');
        }
    },

    async placeOrder() {
        const v = this.selectedVendor;
        const items = (v.serviceList || [])
            .filter(s => this.cart[s.id] > 0)
            .map(s => ({ serviceId: s.id, quantity: this.cart[s.id] }));

        if (!items.length) return this.showToast('Add items to cart first', 'error');

        const address = (this.currentUser?.addresses || []).find(a => a.type === this.selectedAddressType);
        const btn = document.getElementById('confirm-order-btn');
        if (btn) { btn.disabled = true; btn.textContent = 'Placing order…'; }

        try {
            const result = await post('/api/orders', {
                vendorId:      v.id,
                items,
                pickupDate:    this.bookingDate,
                pickupSlot:    this.bookingTime,
                addressType:   this.selectedAddressType,
                addressLine:   address?.line || '',
                paymentMethod: this.paymentMethod
            });
            this.placedOrderId = result.orderId;
            this.placedOrderTotal = result.total;
            this.bookingStep = 4;
            this.navigate('checkout');
        } catch (e) {
            this.showToast(e.message, 'error');
            if (btn) { btn.disabled = false; btn.textContent = 'Confirm Order'; }
        }
    },

    // ── Profile ──────────────────────────────────────────────────────────────
    async loadProfile() {
        try {
            this.currentUser = await get('/api/auth/me');
            this.orderHistory = await get('/api/orders');
            document.getElementById('app-content').innerHTML = this.renderProfile();
        } catch (e) {
            this.showToast('Could not load profile', 'error');
        }
    },

    // ══════════════════════════════════════════════════════════════════════════
    // VIEWS
    // ══════════════════════════════════════════════════════════════════════════

    renderLogin() {
        return `
            <div class="auth-container">
                <div style="text-align:center;margin-bottom:40px;">
                    <i class="fa-solid fa-jug-detergent" style="font-size:48px;color:var(--primary);margin-bottom:16px;"></i>
                    <h1 class="auth-title">LaundryAgg</h1>
                    <p class="auth-subtitle">Clean clothes, delivered to your door.</p>
                </div>
                <div class="input-group">
                    <label>Email</label>
                    <input id="login-email" type="email" class="input-field" placeholder="you@example.com">
                </div>
                <div class="input-group" style="margin-top:12px;">
                    <label>Password</label>
                    <input id="login-password" type="password" class="input-field" placeholder="Your password"
                        onkeydown="if(event.key==='Enter') app.doLogin()">
                </div>
                <button id="login-btn" class="btn-primary" style="margin-top:24px;" onclick="app.doLogin()">Sign In</button>
                <div class="divider">New here?</div>
                <button class="btn-primary" style="background:white;color:var(--text-primary);border:1px solid var(--border-color);"
                    onclick="app.navigate('register')">Create an Account</button>
            </div>`;
    },

    renderRegister() {
        return `
            <div class="auth-container">
                <div style="text-align:center;margin-bottom:32px;">
                    <i class="fa-solid fa-jug-detergent" style="font-size:40px;color:var(--primary);margin-bottom:12px;"></i>
                    <h1 class="auth-title" style="font-size:24px;">Create Account</h1>
                </div>
                <div class="input-group">
                    <label>Full Name *</label>
                    <input id="reg-name" type="text" class="input-field" placeholder="Priya S.">
                </div>
                <div class="input-group" style="margin-top:12px;">
                    <label>Email *</label>
                    <input id="reg-email" type="email" class="input-field" placeholder="you@example.com">
                </div>
                <div class="input-group" style="margin-top:12px;">
                    <label>Password *</label>
                    <input id="reg-password" type="password" class="input-field" placeholder="Min 6 characters">
                </div>
                <div class="input-group" style="margin-top:12px;">
                    <label>Phone (optional)</label>
                    <input id="reg-phone" type="tel" class="input-field" placeholder="+91 98765 43210">
                </div>
                <button id="reg-btn" class="btn-primary" style="margin-top:24px;" onclick="app.doRegister()">Create Account</button>
                <div class="divider">Already have an account?</div>
                <button class="btn-primary" style="background:white;color:var(--text-primary);border:1px solid var(--border-color);"
                    onclick="app.navigate('login')">Sign In</button>
            </div>`;
    },

    renderLocation() {
        return `
            <div class="location-container">
                <div class="icon-large"><i class="fa-solid fa-location-dot"></i></div>
                <h2 class="location-title">Find nearby services</h2>
                <p class="location-desc">We need your location to show you the best laundry vendors and accurate pickup slots.</p>
                <button class="btn-primary" style="margin-bottom:16px;display:flex;align-items:center;justify-content:center;gap:8px;"
                    onclick="app.navigate('home')">
                    <i class="fa-solid fa-location-crosshairs"></i> Use Current Location
                </button>
                <div class="divider">OR</div>
                <div class="input-group" style="width:100%;text-align:left;">
                    <label>Enter Pincode</label>
                    <div style="display:flex;gap:12px;">
                        <input type="text" class="input-field" placeholder="e.g. 560102" value="560102">
                        <button class="btn-primary" style="width:auto;padding:0 24px;" onclick="app.navigate('home')">
                            <i class="fa-solid fa-arrow-right"></i>
                        </button>
                    </div>
                </div>
            </div>`;
    },

    renderHome() {
        let filtered = [...this.vendors].filter(v => {
            if (this.activeFilter === 'All') return true;
            return v.services.includes(this.activeFilter);
        });
        filtered.sort((a, b) => {
            if (this.activeSort === 'distance') return a.distanceValue - b.distanceValue;
            if (this.activeSort === 'price')    return a.priceValue - b.priceValue;
            if (this.activeSort === 'rating')   return b.rating - a.rating;
            if (this.activeSort === 'eta')      return a.etaValue - b.etaValue;
            return 0;
        });

        const vendorHTML = filtered.length === 0 ? `
            <div class="empty-state">
                <div class="empty-icon"><i class="fa-solid fa-shop-slash"></i></div>
                <h3>No vendors found</h3>
                <p>Try changing your filter or check back later.</p>
            </div>` :
            filtered.map(v => `
                <div class="vendor-card" onclick="app.navigate('vendor','${v.id}')">
                    <div class="vendor-header">
                        <div>
                            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                                <div class="vendor-name" style="margin-bottom:0;">${v.name}</div>
                                ${v.verified ? `
                                    <div class="tooltip-wrap" onclick="event.stopPropagation();app.showTooltip('vtt-${v.id}')">
                                        <i class="fa-solid fa-circle-check verified-icon" style="cursor:pointer;"></i>
                                        <div class="tooltip-box" id="vtt-${v.id}">
                                            <strong>Verified by LaundryApp</strong><br>
                                            ✓ Government ID checked<br>✓ Facility inspected<br>✓ 3 test orders completed
                                        </div>
                                    </div>` : ''}
                            </div>
                            <div class="vendor-meta">
                                <span><i class="fa-solid fa-location-dot"></i> ${v.distance}</span>
                                <i class="fa-solid fa-circle"></i>
                                <span><i class="fa-regular fa-clock"></i> ${v.eta} ETA</span>
                            </div>
                        </div>
                        <div class="rating"><i class="fa-solid fa-star"></i> ${v.rating}</div>
                    </div>
                    <div class="vendor-services"><i class="fa-solid fa-jug-detergent" style="margin-right:4px;"></i> ${v.services.join(', ')}</div>
                    <div class="vendor-footer">
                        <div class="price-range">${v.priceRange}</div>
                        ${v.hasGuarantee ? `
                            <div class="tooltip-wrap" onclick="event.stopPropagation();app.showTooltip('ptt-${v.id}')" style="display:inline-flex;">
                                <div class="protected-badge"><i class="fa-solid fa-shield-halved"></i> Protected</div>
                                <div class="tooltip-box" id="ptt-${v.id}" style="right:0;left:auto;">
                                    This vendor compensates for lost or damaged garments.
                                </div>
                            </div>` : ''}
                    </div>
                </div>`).join('');

        const filters = ['All','Basic Wash','Dry Clean','Ironing','Shoe Wash'];
        return `
            <div class="header">
                <div class="header-top">
                    <div>
                        <div class="header-subtitle">Delivering to</div>
                        <div class="location-pill">Home - HSR Layout <i class="fa-solid fa-chevron-down" style="font-size:10px;"></i></div>
                    </div>
                    <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(this.currentUser?.name||'U')}&background=EFF6FF&color=2563EB&rounded=true"
                        style="width:40px;height:40px;" alt="Profile">
                </div>
                <div class="search-container">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" class="search-input" placeholder="Search for laundry, dry cleaning...">
                </div>
                <div class="filter-scroll">
                    ${filters.map(f => `<div class="chip ${this.activeFilter===f?'active':''}" onclick="app.setFilter('${f}')">${f}</div>`).join('')}
                </div>
                <div class="sort-container">
                    <label>Sort by:</label>
                    <select class="sort-select" onchange="app.setSort(this.value)">
                        <option value="distance" ${this.activeSort==='distance'?'selected':''}>Distance</option>
                        <option value="price"    ${this.activeSort==='price'?'selected':''}>Price (Low to High)</option>
                        <option value="rating"   ${this.activeSort==='rating'?'selected':''}>Rating</option>
                        <option value="eta"      ${this.activeSort==='eta'?'selected':''}>Fastest Delivery</option>
                    </select>
                </div>
            </div>
            <div class="vendor-list">${vendorHTML}</div>`;
    },

    renderVendor() {
        const v = this.selectedVendor;
        if (!v) return '<div style="padding:40px;text-align:center;">Vendor not found.</div>';

        const reviews = v.reviewsList || [];
        const reviewServices = ['All', ...new Set(reviews.map(r => r.service))];

        const servicesHTML = (v.serviceList || []).map(s => `
            <div class="service-item" style="display:flex;justify-content:space-between;align-items:center;">
                <div class="service-info" style="flex:1;margin-right:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px;">
                        <h4 style="font-size:15px;margin:0;">${s.name}</h4>
                        <div class="service-price" style="font-weight:700;color:var(--primary);font-size:14px;">₹${s.price}/${s.unit}</div>
                    </div>
                    <p style="font-size:12px;color:var(--text-secondary);margin:0;"><i class="fa-regular fa-clock"></i> ${s.eta}</p>
                </div>
                <div class="qty-control">
                    <button class="qty-btn" onclick="app.updateCart('${s.id}',-1)"><i class="fa-solid fa-minus"></i></button>
                    <span class="qty-val" id="qty-${s.id}">0</span>
                    <button class="qty-btn" onclick="app.updateCart('${s.id}',1)"><i class="fa-solid fa-plus"></i></button>
                </div>
            </div>`).join('');

        const stats = v.stats || {};
        return `
            <div class="page-header" style="position:absolute;background:transparent;box-shadow:none;width:100%;z-index:10;">
                <button class="btn-icon" style="background:rgba(255,255,255,0.85);backdrop-filter:blur(4px);box-shadow:var(--shadow-sm);" onclick="app.navigate('home')">
                    <i class="fa-solid fa-arrow-left"></i>
                </button>
            </div>
            <div class="vendor-hero" style="height:220px;background:url('${v.photo}') center/cover;"></div>
            <div class="vendor-profile-content" style="padding:24px 20px;background:var(--bg-main);border-radius:24px 24px 0 0;margin-top:-24px;position:relative;z-index:5;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
                    <div style="flex:1;padding-right:12px;">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <h2 style="font-size:22px;font-weight:700;color:var(--text-primary);margin-bottom:4px;">${v.name}</h2>
                            ${v.verified ? `<i class="fa-solid fa-circle-check verified-icon" style="font-size:18px;"></i>` : ''}
                        </div>
                        <div style="color:var(--text-secondary);font-size:14px;margin-top:2px;">Est. ${v.yearsInOp} years in operation</div>
                    </div>
                    <div style="background:var(--bg-card);padding:8px 12px;border-radius:12px;box-shadow:var(--shadow-sm);text-align:center;min-width:64px;">
                        <div style="font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;gap:4px;">
                            ${v.rating} <i class="fa-solid fa-star" style="color:var(--warning);font-size:12px;"></i>
                        </div>
                        <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${v.reviews} reviews</div>
                    </div>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:20px 0;">
                    ${[
                        [stats.ordersCompleted?.toLocaleString(),'Orders Completed','var(--primary)'],
                        [stats.onTimeRate+'%','On-time Delivery','#16A34A'],
                        [stats.issueRate+'%','Issue Rate', stats.issueRate < 1 ? '#16A34A' : '#D97706']
                    ].map(([val,label,color]) => `
                        <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:12px;text-align:center;">
                            <div style="font-size:18px;font-weight:700;color:${color};">${val}</div>
                            <div style="font-size:11px;color:var(--text-secondary);margin-top:4px;line-height:1.3;">${label}</div>
                        </div>`).join('')}
                </div>

                ${v.guarantee ? `
                <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;padding:16px;margin:0 0 24px;display:flex;gap:12px;align-items:flex-start;">
                    <i class="fa-solid fa-shield-halved" style="color:#16A34A;font-size:20px;margin-top:2px;"></i>
                    <div>
                        <div style="font-weight:600;color:#166534;font-size:14px;margin-bottom:6px;">Garment Protection Guarantee</div>
                        <div style="font-size:13px;color:#15803D;line-height:1.4;">${v.guarantee}</div>
                    </div>
                </div>` : ''}

                <div class="section-title" style="padding:0 0 12px 0;">Pickup Availability</div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:28px;">
                    ${(v.slots||[]).map(s => `<div class="chip" style="margin-bottom:8px;border:1px solid var(--border-color);background:white;">${s}</div>`).join('')}
                </div>

                <div class="section-title" style="padding:0 0 12px 0;display:flex;justify-content:space-between;align-items:center;">
                    Services <span style="font-size:13px;font-weight:400;color:var(--text-secondary);">Select quantity</span>
                </div>
                <div style="margin-bottom:28px;display:flex;flex-direction:column;gap:12px;">${servicesHTML}</div>

                <div class="section-title" style="padding:0 0 12px 0;">Recent Reviews</div>
                <div style="display:flex;gap:8px;margin-bottom:16px;overflow-x:auto;padding-bottom:4px;">
                    ${reviewServices.map(f => `
                        <div class="chip review-filter-chip ${f==='All'?'active':''}" data-filter="${f}"
                            onclick="app.setReviewFilter('${f}')" style="font-size:12px;padding:6px 12px;">${f}</div>`).join('')}
                </div>
                <div id="reviews-container" style="display:flex;flex-direction:column;gap:12px;margin-bottom:100px;">
                    ${reviews.map(r => `
                        <div class="review-card">
                            <div class="review-header">
                                <div class="reviewer-name">${r.name}</div>
                                <div class="review-service">${r.service}</div>
                            </div>
                            <div class="review-rating">
                                <i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i>
                                <i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i>
                            </div>
                            <p class="review-text">"${r.text}"</p>
                        </div>`).join('')}
                </div>
            </div>
            <div class="bottom-action-bar" style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px 30px;">
                <div>
                    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:2px;">Total Estimate</div>
                    <div id="cart-total-amount" style="font-size:22px;font-weight:700;color:var(--primary);">₹0</div>
                </div>
                <button id="book-now-btn" class="btn-primary" style="width:auto;padding:14px 40px;opacity:0.5;pointer-events:none;"
                    onclick="app.startBooking()">Book Now</button>
            </div>`;
    },

    renderCheckout() {
        if (this.bookingStep === 1) return this.renderCheckoutStep1();
        if (this.bookingStep === 2) return this.renderCheckoutStep2();
        if (this.bookingStep === 3) return this.renderCheckoutStep3();
        if (this.bookingStep === 4) return this.renderCheckoutSuccess();
    },

    renderCheckoutStep1() {
        const v = this.selectedVendor;
        const total = this.getCartTotal();
        const estRange = total > 0 ? `₹${Math.floor(total*0.9)} – ₹${Math.floor(total*1.2)}` : '₹0';
        const servicesHTML = (v.serviceList||[]).map(s => `
            <div class="service-item" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <div style="flex:1;margin-right:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px;">
                        <h4 style="font-size:15px;margin:0;">${s.name}</h4>
                        <div style="font-weight:700;color:var(--primary);font-size:14px;">₹${s.price}/${s.unit}</div>
                    </div>
                </div>
                <div class="qty-control">
                    <button class="qty-btn" onclick="app.updateCart('${s.id}',-1)"><i class="fa-solid fa-minus"></i></button>
                    <span class="qty-val" id="qty-${s.id}">${this.cart[s.id]||0}</span>
                    <button class="qty-btn" onclick="app.updateCart('${s.id}',1)"><i class="fa-solid fa-plus"></i></button>
                </div>
            </div>`).join('');

        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <button class="btn-icon" onclick="app.navigate('vendor','${v.id}')"><i class="fa-solid fa-arrow-left"></i></button>
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Step 1: Services</div>
                <div style="width:40px;"></div>
            </div>
            <div style="padding:20px;padding-bottom:100px;">
                <h3 style="margin-bottom:16px;font-size:18px;">Select Services</h3>
                <div style="display:flex;flex-direction:column;">${servicesHTML}</div>
                <div style="background:var(--primary-light);padding:16px;border-radius:12px;margin-top:12px;border:1px solid #BFDBFE;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <div style="color:var(--primary);font-weight:600;">Subtotal</div>
                        <div style="color:var(--primary);font-weight:700;font-size:18px;" id="checkout-subtotal">₹${total}</div>
                    </div>
                    <div style="font-size:13px;color:var(--text-secondary);line-height:1.4;">
                        Estimated range: <strong id="checkout-est">${estRange}</strong>
                        <div style="margin-top:4px;color:var(--warning);display:flex;gap:6px;align-items:flex-start;">
                            <i class="fa-solid fa-circle-info" style="margin-top:2px;"></i> Exact price confirmed after weighing at pickup.
                        </div>
                    </div>
                </div>
            </div>
            <div class="bottom-action-bar">
                <button id="step1-next" class="btn-primary" onclick="app.bookingStep=2;app.navigate('checkout')"
                    ${total===0?'style="opacity:0.5;pointer-events:none;"':''}>Next: Pickup Slot</button>
            </div>`;
    },

    renderCheckoutStep2() {
        const dates = ['Today','Tomorrow','Day After'];
        const slots = ['9–11 AM','2–4 PM','5–7 PM'];
        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <button class="btn-icon" onclick="app.bookingStep=1;app.navigate('checkout')"><i class="fa-solid fa-arrow-left"></i></button>
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Step 2: Pickup Slot</div>
                <div style="width:40px;"></div>
            </div>
            <div style="padding:20px;padding-bottom:100px;">
                <h3 style="margin-bottom:16px;">Select Date</h3>
                <div style="display:flex;gap:12px;margin-bottom:24px;overflow-x:auto;">
                    ${dates.map(d => `<div class="slot-chip ${this.bookingDate===d?'selected':''}" onclick="app.bookingDate='${d}';app.navigate('checkout')">${d}</div>`).join('')}
                </div>
                <h3 style="margin-bottom:16px;">Select Time</h3>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    ${slots.map(t => `<div class="slot-chip ${this.bookingTime===t?'selected':''}" onclick="app.bookingTime='${t}';app.navigate('checkout')">${t}</div>`).join('')}
                </div>
            </div>
            <div class="bottom-action-bar">
                <button class="btn-primary" onclick="app.bookingStep=3;app.navigate('checkout')"
                    ${!this.bookingTime?'style="opacity:0.5;pointer-events:none;"':''}>Next: Summary</button>
            </div>`;
    },

    renderCheckoutStep3() {
        const v = this.selectedVendor;
        const total = this.getCartTotal();
        const estRange = `₹${Math.floor(total*0.9)} – ₹${Math.floor(total*1.2)}`;
        const cartItemsHTML = (v.serviceList||[]).filter(s => this.cart[s.id] > 0).map(s => `
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:14px;">
                <div>${this.cart[s.id]}x ${s.name}</div>
                <div style="font-weight:600;">₹${this.cart[s.id]*s.price}</div>
            </div>`).join('');

        const addresses = this.currentUser?.addresses || [];
        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <button class="btn-icon" onclick="app.bookingStep=2;app.navigate('checkout')"><i class="fa-solid fa-arrow-left"></i></button>
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Step 3: Summary</div>
                <div style="width:40px;"></div>
            </div>
            <div style="padding:20px;padding-bottom:120px;overflow-y:auto;">
                <div class="summary-section">
                    <div class="summary-header"><h3>Vendor</h3></div>
                    <div style="font-weight:600;">${v.name}</div>
                </div>
                <div class="summary-section">
                    <div class="summary-header">
                        <h3>Services</h3>
                        <a href="#" onclick="app.bookingStep=1;app.navigate('checkout')">Edit</a>
                    </div>
                    ${cartItemsHTML}
                    <div style="border-top:1px dashed var(--border-color);margin-top:12px;padding-top:12px;display:flex;justify-content:space-between;font-weight:700;">
                        <div>Estimated Total</div>
                        <div style="color:var(--primary);">${estRange}</div>
                    </div>
                </div>
                <div class="summary-section">
                    <div class="summary-header">
                        <h3>Pickup Slot</h3>
                        <a href="#" onclick="app.bookingStep=2;app.navigate('checkout')">Edit</a>
                    </div>
                    <div style="font-size:14px;font-weight:500;">
                        <i class="fa-regular fa-calendar" style="color:var(--text-secondary);margin-right:6px;"></i>
                        ${this.bookingDate}, ${this.bookingTime}
                    </div>
                </div>
                <div class="summary-section">
                    <div class="summary-header"><h3>Pickup Address</h3></div>
                    <div style="display:flex;gap:10px;margin-bottom:12px;">
                        ${addresses.map(a => `
                            <div class="addr-chip ${this.selectedAddressType===a.type?'selected':''}"
                                onclick="app.selectedAddressType='${a.type}';app.navigate('checkout')">
                                <i class="fa-solid ${a.type==='Home'?'fa-house':'fa-briefcase'}"></i> ${a.type}
                            </div>`).join('')}
                    </div>
                    <div style="font-size:13px;color:var(--text-secondary);line-height:1.5;">
                        ${addresses.find(a=>a.type===this.selectedAddressType)?.line||''}
                    </div>
                </div>
                <div class="summary-section">
                    <div class="summary-header"><h3>Payment Method</h3></div>
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        ${['UPI','Cash'].map(m => `
                            <label style="display:flex;align-items:center;gap:12px;padding:12px;border:1px solid ${this.paymentMethod===m?'var(--primary)':'var(--border-color)'};
                                border-radius:var(--radius-md);${this.paymentMethod===m?'background:var(--primary-light);':''};cursor:pointer;">
                                <input type="radio" name="payment" ${this.paymentMethod===m?'checked':''} onclick="app.paymentMethod='${m}';app.navigate('checkout')">
                                <div style="font-weight:500;">${m === 'UPI' ? 'UPI (GPay, PhonePe)' : 'Cash on Delivery'}</div>
                            </label>`).join('')}
                    </div>
                </div>
            </div>
            <div class="bottom-action-bar">
                <button id="confirm-order-btn" class="btn-primary" onclick="app.placeOrder()">Confirm Order</button>
            </div>`;
    },

    renderCheckoutSuccess() {
        const v = this.selectedVendor;
        return `
            <div style="min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px;text-align:center;background:var(--bg-card);">
                <div style="width:80px;height:80px;background:var(--accent-light);color:var(--accent);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:40px;margin-bottom:24px;">
                    <i class="fa-solid fa-check"></i>
                </div>
                <h2 style="font-size:24px;font-weight:700;margin-bottom:8px;">Order Confirmed!</h2>
                <p style="color:var(--text-secondary);margin-bottom:24px;">Your order has been placed with <strong>${v?.name||'the vendor'}</strong>.</p>
                <div style="background:var(--bg-main);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:20px;width:100%;text-align:left;margin-bottom:16px;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
                        <span style="color:var(--text-secondary);font-size:14px;">Order ID</span>
                        <span style="font-weight:600;">${this.placedOrderId||'—'}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;margin-bottom:12px;">
                        <span style="color:var(--text-secondary);font-size:14px;">Total</span>
                        <span style="font-weight:600;">₹${this.placedOrderTotal||0}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;">
                        <span style="color:var(--text-secondary);font-size:14px;">Pickup</span>
                        <span style="font-weight:600;">${this.bookingDate}, ${this.bookingTime}</span>
                    </div>
                </div>
                <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:var(--radius-md);padding:16px;width:100%;text-align:left;margin-bottom:16px;display:flex;gap:12px;align-items:flex-start;">
                    <i class="fa-solid fa-shield-halved" style="color:#16A34A;font-size:20px;flex-shrink:0;"></i>
                    <div>
                        <div style="font-weight:600;color:#166534;font-size:14px;margin-bottom:4px;">Garment Protection Policy</div>
                        <div style="font-size:13px;color:#15803D;line-height:1.5;">Your clothes are covered. If anything goes wrong, we'll make it right.</div>
                    </div>
                </div>
                <div style="width:100%;margin-top:28px;">
                    <button class="btn-primary" style="width:100%;margin-bottom:12px;" onclick="app.cart={};app.navigate('orders')">Track Order</button>
                    <button class="btn-primary" style="width:100%;background:transparent;color:var(--text-primary);border:1px solid var(--border-color);"
                        onclick="app.cart={};app.navigate('home')">Back to Home</button>
                </div>
            </div>`;
    },

    renderOrders() {
        const order = this.currentOrder;

        if (!order) {
            const historyHTML = this.orderHistory.length === 0 ? `
                <div class="empty-state">
                    <div class="empty-icon"><i class="fa-solid fa-basket-shopping"></i></div>
                    <h3>No orders yet</h3>
                    <p>Place your first laundry order to see it here.</p>
                    <button class="btn-primary" style="margin-top:16px;" onclick="app.navigate('home')">Browse Vendors</button>
                </div>` :
                this.orderHistory.map(o => `
                    <div class="profile-row" style="align-items:flex-start;">
                        <div class="profile-row-icon" style="background:var(--accent-light);color:var(--accent);margin-top:2px;">
                            <i class="fa-solid fa-jug-detergent"></i>
                        </div>
                        <div class="profile-row-body">
                            <div class="profile-row-label">${o.vendorName}</div>
                            <div class="profile-row-sub">${o.date} · <strong>₹${o.total}</strong></div>
                            <div style="display:inline-block;margin-top:4px;background:var(--accent-light);color:var(--accent);font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px;">${o.status}</div>
                        </div>
                        <div style="font-size:12px;color:var(--text-secondary);">${o.id}</div>
                    </div>`).join('');

            return `
                <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                    <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Orders</div>
                </div>
                <div style="padding:20px;padding-bottom:100px;">
                    <h3 style="margin-bottom:16px;">Order History</h3>
                    ${historyHTML}
                </div>`;
        }

        const steps = order.steps || [];
        const stepsHTML = steps.map(s => {
            let icon = '';
            if (s.status === 'completed') icon = '<i class="fa-solid fa-circle-check" style="color:#16A34A;background:white;border-radius:50%;"></i>';
            else if (s.status === 'active') icon = '<i class="fa-solid fa-circle-notch fa-spin" style="color:var(--primary);background:white;border-radius:50%;"></i>';
            else icon = '<i class="fa-solid fa-circle" style="color:var(--border-color);background:white;border-radius:50%;font-size:14px;"></i>';
            return `
                <div class="tracking-step ${s.status}">
                    <div class="tracking-icon">${icon}</div>
                    <div class="tracking-content">
                        <div class="tracking-title">${s.label}</div>
                        ${s.time ? `<div class="tracking-time">${new Date(s.time).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</div>` : ''}
                    </div>
                </div>`;
        }).join('');

        const notifHTML = (order.events||[]).map(e => `
            <div style="display:flex;gap:14px;padding:14px 0;border-bottom:1px solid var(--border-color);">
                <div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex-shrink:0;width:52px;">
                    <div style="width:32px;height:32px;border-radius:50%;background:${e.color}18;display:flex;align-items:center;justify-content:center;">
                        <i class="fa-solid ${e.icon}" style="color:${e.color};font-size:13px;"></i>
                    </div>
                    <div style="font-size:11px;color:var(--text-secondary);font-weight:500;">${e.time}</div>
                </div>
                <div style="flex:1;padding-top:6px;font-size:14px;color:var(--text-primary);line-height:1.4;">${e.text}</div>
            </div>`).join('');

        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Order Tracking</div>
                <button class="btn-icon" style="position:absolute;right:16px;" onclick="document.getElementById('notif-panel').classList.add('open')">
                    <i class="fa-solid fa-bell"></i>
                </button>
            </div>
            <div style="padding:20px;padding-bottom:120px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
                    <div>
                        <div style="font-weight:700;font-size:18px;">Order ${order.id}</div>
                        <div style="color:var(--text-secondary);font-size:14px;">${order.vendorName}</div>
                    </div>
                    <div style="background:var(--primary-light);color:var(--primary);padding:6px 12px;border-radius:16px;font-size:13px;font-weight:600;">
                        ${order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                    </div>
                </div>
                <div class="summary-section">
                    <div class="tracking-timeline">${stepsHTML}</div>
                </div>
                <button class="btn-primary" style="width:100%;margin-bottom:12px;display:flex;align-items:center;justify-content:center;gap:8px;"
                    onclick="app.navigate('payment')">
                    <i class="fa-solid fa-file-invoice"></i> View Invoice
                </button>
            </div>
            <div id="notif-panel" class="modal-overlay" onclick="if(event.target===this)this.classList.remove('open')">
                <div class="modal-content" style="max-height:80vh;overflow-y:auto;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <h3 style="font-size:18px;font-weight:700;margin:0;">Order Updates</h3>
                        <button class="btn-icon" onclick="document.getElementById('notif-panel').classList.remove('open')"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">Order ${order.id} · ${order.vendorName}</div>
                    <div>${notifHTML}</div>
                </div>
            </div>`;
    },

    renderGarmentIssue() {
        const countdownEndMs = Date.now() + (1 * 60 * 60 * 1000) + (23 * 60 * 1000);
        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <button class="btn-icon" onclick="app.navigate('orders')"><i class="fa-solid fa-arrow-left"></i></button>
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Garment Issue</div>
                <div style="width:40px;"></div>
            </div>
            <div style="background:#FFF1F2;border-bottom:1px solid #FECDD3;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;">
                <div style="font-size:13px;color:#BE123C;font-weight:500;"><i class="fa-solid fa-hourglass-half" style="margin-right:6px;"></i> Please respond within</div>
                <div id="garment-countdown" style="font-size:15px;font-weight:700;color:#BE123C;">1:23:00</div>
            </div>
            <div style="padding:20px;padding-bottom:120px;">
                <div style="position:relative;border-radius:var(--radius-md);overflow:hidden;margin-bottom:20px;box-shadow:var(--shadow-md);">
                    <img src="https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=600&h=400&q=80"
                        style="width:100%;height:220px;object-fit:cover;display:block;" alt="Garment">
                    <div style="position:absolute;top:35%;left:55%;width:60px;height:60px;border-radius:50%;border:3px solid #EF4444;box-shadow:0 0 0 4px rgba(239,68,68,0.25);"></div>
                    <div style="position:absolute;bottom:0;left:0;right:0;padding:12px 16px;background:linear-gradient(transparent,rgba(0,0,0,0.6));">
                        <div style="color:white;font-size:13px;font-weight:600;">Silk Saree — Light Blue</div>
                    </div>
                </div>
                <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;margin-bottom:20px;">
                    <p style="font-size:14px;color:var(--text-primary);line-height:1.6;margin:0;">
                        We noticed a <strong>light oil stain</strong> near the pallu of your silk saree. Standard wash may not fully remove this.
                        We recommend a <strong>specialist solvent treatment</strong>.
                    </p>
                </div>
                <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;margin-bottom:24px;">
                    <div style="font-weight:600;font-size:15px;margin-bottom:12px;">Special Treatment Details</div>
                    ${[['Treatment type','Solvent stain removal'],['Extra time','+4 hours'],['Additional cost','+₹50'],['Success rate','92%']].map(([k,v]) => `
                        <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:8px;">
                            <span style="color:var(--text-secondary);">${k}</span>
                            <span style="font-weight:500;">${v}</span>
                        </div>`).join('')}
                </div>
            </div>
            <div class="bottom-action-bar" style="flex-direction:column;gap:12px;padding:16px 20px 28px;">
                <button class="btn-primary" style="width:100%;" onclick="app.showToast('Special treatment approved!','success');app.navigate('orders')">
                    <i class="fa-solid fa-check"></i> Approve (+₹50)
                </button>
                <button class="btn-primary" style="width:100%;background:white;color:var(--text-primary);border:1px solid var(--border-color);"
                    onclick="app.showToast('Declined — standard wash will proceed.','info');app.navigate('orders')">
                    Decline — Standard Wash
                </button>
            </div>
            <script>
                (function(){
                    const end=${countdownEndMs};
                    function tick(){
                        let rem=Math.max(0,Math.floor((end-Date.now())/1000));
                        const el=document.getElementById('garment-countdown');
                        if(!el)return;
                        el.textContent=Math.floor(rem/3600)+':'+String(Math.floor((rem%3600)/60)).padStart(2,'0')+':'+String(rem%60).padStart(2,'0');
                        if(rem>0)setTimeout(tick,1000);
                    }
                    tick();
                })();
            <\/script>`;
    },

    renderPayment() {
        const order = this.currentOrder;
        let subtotal = 0, serviceFee = 20, deliveryFee = 30, tax = 0, finalTotal = 0;
        let itemsHTML = '';

        if (order) {
            subtotal = order.subtotal;
            serviceFee = order.serviceFee;
            deliveryFee = order.deliveryFee;
            tax = order.tax;
            finalTotal = order.total;
            itemsHTML = (order.items||[]).map(i => `
                <div style="display:flex;justify-content:space-between;margin-bottom:12px;font-size:14px;">
                    <div style="color:var(--text-secondary);">${i.quantity}x ${i.service_name} (@ ₹${i.unit_price}/${i.unit||'piece'})</div>
                    <div style="font-weight:600;">₹${i.quantity*i.unit_price}</div>
                </div>`).join('');
        } else {
            subtotal = 170; tax = Math.round(subtotal*0.05);
            finalTotal = subtotal + serviceFee + deliveryFee + tax;
            itemsHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:12px;font-size:14px;">
                <div style="color:var(--text-secondary);">Mock items</div><div style="font-weight:600;">₹170</div></div>`;
        }

        return `
            <div class="page-header" style="background:var(--bg-card);position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border-color);">
                <button class="btn-icon" onclick="app.navigate('orders')"><i class="fa-solid fa-arrow-left"></i></button>
                <div style="font-weight:600;font-size:16px;flex:1;text-align:center;">Final Payment</div>
                <div style="width:40px;"></div>
            </div>
            <div style="padding:20px;padding-bottom:120px;">
                <h2 style="font-size:24px;font-weight:700;margin-bottom:8px;">₹${finalTotal}</h2>
                <p style="color:var(--text-secondary);margin-bottom:24px;">Due for Order ${order?.id||'—'}</p>
                <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:20px;margin-bottom:24px;">
                    <div style="font-weight:600;font-size:16px;margin-bottom:16px;">Price Breakdown</div>
                    ${itemsHTML}
                    <div style="border-top:1px dashed var(--border-color);margin:16px 0;"></div>
                    ${[['Subtotal',subtotal],['Service Fee',serviceFee],['Delivery Fee',deliveryFee],['Taxes (5%)',tax]].map(([l,v]) => `
                        <div style="display:flex;justify-content:space-between;margin-bottom:12px;font-size:14px;">
                            <div style="color:var(--text-secondary);">${l}</div>
                            <div style="font-weight:600;">₹${v}</div>
                        </div>`).join('')}
                    <div style="border-top:1px solid var(--border-color);margin:16px 0;padding-top:16px;display:flex;justify-content:space-between;align-items:center;">
                        <div style="font-weight:700;font-size:16px;">Total to Pay</div>
                        <div style="font-weight:700;font-size:18px;color:var(--primary);">₹${finalTotal}</div>
                    </div>
                </div>
            </div>
            <div class="bottom-action-bar">
                <button class="btn-primary" onclick="app.showToast('Payment successful!','success');app.navigate('home')">Pay ₹${finalTotal}</button>
            </div>`;
    },

    toggleNotif(key) {
        this.profile.notifications[key] = !this.profile.notifications[key];
        const track = document.getElementById('notif-track-' + key);
        const inp   = document.getElementById('notif-inp-' + key);
        if (!track || !inp) return;
        inp.checked = this.profile.notifications[key];
        track.style.background = this.profile.notifications[key] ? 'var(--accent)' : 'var(--border-color)';
        track.querySelector('.toggle-thumb').style.transform = this.profile.notifications[key] ? 'translateX(20px)' : '';
    },

    toggleFaq(el) {
        const item = el.closest('.faq-item');
        const isOpen = item.classList.contains('open');
        document.querySelectorAll('.faq-item.open').forEach(f => f.classList.remove('open'));
        if (!isOpen) item.classList.add('open');
    },

    copyReferral() {
        const code = this.currentUser?.name?.toUpperCase().split(' ')[0] + '50' || 'FRIEND50';
        navigator.clipboard?.writeText(code).catch(() => {});
        const btn = document.getElementById('copy-referral-btn');
        if (btn) { btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied!'; setTimeout(() => btn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy', 2000); }
    },

    openContactSheet() {
        const body = document.getElementById('sheet-body');
        if (!body) return;
        body.innerHTML = `
            <div style="padding:8px 0 24px;">
                <div style="font-size:18px;font-weight:700;margin-bottom:4px;">Contact Support</div>
                <div style="font-size:13px;color:var(--text-secondary);margin-bottom:24px;">Mon–Sat, 9 AM – 8 PM</div>
                <div style="display:flex;flex-direction:column;gap:12px;">
                    <button class="btn-primary" style="display:flex;align-items:center;justify-content:center;gap:10px;padding:14px;">
                        <i class="fa-solid fa-comment-dots"></i> Chat with us
                    </button>
                    <a href="tel:+918001234567" class="btn-primary" style="display:flex;align-items:center;justify-content:center;gap:10px;padding:14px;text-decoration:none;background:white;color:var(--text-primary);border:1px solid var(--border-color);">
                        <i class="fa-solid fa-phone" style="color:var(--accent);"></i> Call +91 800-123-4567
                    </a>
                </div>
            </div>`;
        document.getElementById('bottom-sheet').classList.add('open');
    },

    renderProfile() {
        const u = this.currentUser;
        const name = u?.name || 'User';
        const addresses = u?.addresses || [];
        const notifRows = [
            { key: 'orderUpdates', label: 'Order updates', sub: 'Pickup, washing, delivery status' },
            { key: 'delayAlerts',  label: 'Delay alerts',  sub: 'Notified if your order is delayed' },
            { key: 'promotional',  label: 'Offers',        sub: 'Deals, discounts & referral rewards' }
        ].map(n => `
            <div class="profile-row">
                <div class="profile-row-body">
                    <div class="profile-row-label">${n.label}</div>
                    <div class="profile-row-sub">${n.sub}</div>
                </div>
                <label class="toggle-switch" onclick="event.preventDefault();app.toggleNotif('${n.key}')">
                    <input type="checkbox" id="notif-inp-${n.key}" ${this.profile.notifications[n.key]?'checked':''}>
                    <div class="toggle-track" id="notif-track-${n.key}" style="background:${this.profile.notifications[n.key]?'var(--accent)':'var(--border-color)'};">
                        <div class="toggle-thumb" style="transform:${this.profile.notifications[n.key]?'translateX(20px)':'none'};"></div>
                    </div>
                </label>
            </div>`).join('');

        const orderRows = this.orderHistory.length === 0
            ? '<div style="padding:12px 16px;color:var(--text-secondary);font-size:14px;">No past orders yet.</div>'
            : this.orderHistory.map(o => `
                <div class="profile-row" style="align-items:flex-start;">
                    <div class="profile-row-icon" style="background:var(--accent-light);color:var(--accent);margin-top:2px;">
                        <i class="fa-solid fa-jug-detergent"></i>
                    </div>
                    <div class="profile-row-body">
                        <div class="profile-row-label">${o.vendorName}</div>
                        <div class="profile-row-sub">${o.date} · <strong>₹${o.total}</strong></div>
                        <div style="display:inline-block;margin-top:4px;background:var(--accent-light);color:var(--accent);font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px;">${o.status}</div>
                    </div>
                </div>`).join('');

        const faqs = [
            { q: 'How is the final price calculated?', a: 'Based on actual weight measured at pickup. You get an estimate upfront and must approve before processing begins.' },
            { q: 'What if my clothes are damaged or lost?', a: 'All verified vendors are covered by our Garment Protection Policy. You can raise a dispute and receive compensation.' },
            { q: 'Can I cancel or reschedule my pickup?', a: 'Yes — up to 1 hour before pickup at no charge. After that, a ₹20 cancellation fee applies.' },
            { q: 'How do I track my order?', a: 'Go to the Orders tab. You\'ll see live status updates and a notification log for each step.' }
        ].map((f, i) => `
            <div class="faq-item" id="faq-${i}">
                <button class="faq-question" onclick="app.toggleFaq(this)">
                    <span>${f.q}</span><i class="fa-solid fa-chevron-down"></i>
                </button>
                <div class="faq-answer">${f.a}</div>
            </div>`).join('');

        const referralCode = name.toUpperCase().split(' ')[0] + '50';

        return `
            <div class="header" style="padding:20px 20px 16px;">
                <div style="font-size:20px;font-weight:700;margin-bottom:16px;">Profile</div>
                <div style="display:flex;align-items:center;gap:14px;">
                    <div class="profile-avatar">${name.charAt(0)}</div>
                    <div>
                        <div style="font-size:18px;font-weight:700;">${name}</div>
                        <div style="font-size:13px;color:var(--text-secondary);margin-top:2px;">${u?.email||''}</div>
                    </div>
                    <button class="profile-link-btn" style="margin-left:auto;color:#DC2626;" onclick="app.doLogout()">Sign Out</button>
                </div>
            </div>
            <div style="padding:16px 0 100px;">
                <div class="profile-section">
                    <div class="profile-section-header">
                        <div class="profile-section-title"><i class="fa-solid fa-location-dot"></i> Saved Addresses</div>
                    </div>
                    ${addresses.map(a => `
                        <div class="profile-row">
                            <div class="profile-row-icon" style="background:${a.type==='Home'?'var(--primary-light)':'#F0FDF4'};color:${a.type==='Home'?'var(--primary)':'var(--accent)'};">
                                <i class="fa-solid ${a.type==='Home'?'fa-house':'fa-briefcase'}"></i>
                            </div>
                            <div class="profile-row-body">
                                <div class="profile-row-label">${a.type}</div>
                                <div class="profile-row-sub">${a.line}</div>
                            </div>
                        </div>`).join('')}
                </div>
                <div class="profile-section">
                    <div class="profile-section-header">
                        <div class="profile-section-title"><i class="fa-solid fa-clock-rotate-left"></i> Order History</div>
                    </div>
                    ${orderRows}
                </div>
                <div class="profile-section">
                    <div class="profile-section-header">
                        <div class="profile-section-title"><i class="fa-solid fa-bell"></i> Notification Preferences</div>
                    </div>
                    ${notifRows}
                </div>
                <div class="profile-section" style="overflow:visible;">
                    <div class="profile-section-header">
                        <div class="profile-section-title"><i class="fa-solid fa-gift"></i> Refer a Friend</div>
                    </div>
                    <div style="padding:12px 16px 6px;font-size:13px;color:var(--text-secondary);line-height:1.5;">
                        Refer a friend and get <strong style="color:var(--text-primary);">₹50 off</strong> your next order.
                    </div>
                    <div class="referral-code-box">
                        <div class="referral-code">${referralCode}</div>
                        <button id="copy-referral-btn" class="profile-link-btn" onclick="app.copyReferral()" style="display:flex;align-items:center;gap:4px;">
                            <i class="fa-regular fa-copy"></i> Copy
                        </button>
                    </div>
                </div>
                <div class="profile-section">
                    <div class="profile-section-header">
                        <div class="profile-section-title"><i class="fa-solid fa-headset"></i> Help & Support</div>
                    </div>
                    <div class="profile-row" style="cursor:pointer;" onclick="app.openContactSheet()">
                        <div class="profile-row-icon" style="background:var(--accent-light);color:var(--accent);"><i class="fa-solid fa-comment-dots"></i></div>
                        <div class="profile-row-body">
                            <div class="profile-row-label">Contact us</div>
                            <div class="profile-row-sub">Chat or call our support team</div>
                        </div>
                        <i class="fa-solid fa-chevron-right" style="color:var(--text-tertiary);font-size:12px;"></i>
                    </div>
                    <div style="padding:4px 0;">
                        <div style="padding:10px 16px 4px;font-size:12px;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;">FAQ</div>
                        ${faqs}
                    </div>
                </div>
            </div>`;
    }
};

document.addEventListener('DOMContentLoaded', () => app.init());
