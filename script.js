const state = {
    menuItems: [],
    categories: [],
    activeCategory: "All",
    searchTerm: "",
    cart: JSON.parse(localStorage.getItem("fatfood_cart") || "[]"),
    trackedCode: localStorage.getItem("fatfood_tracking_code") || "",
    trackedOrder: null,
    trackingSteps: [],
    trackingIntervalId: null,
    backendAvailable: null,
};

const DEFAULT_MENU = [
    { id: 1, name: "Classic Cheeseburger", price: 8.99, description: "Juicy beef patty with melted cheese, lettuce, and tomato.", category: "Burgers", image: "images/burger.png", status: "In Stock", prepTime: 15, isFeatured: true, tags: ["Beef", "Popular"], ratingAverage: 5, ratingCount: 2 },
    { id: 2, name: "Pepperoni Pizza", price: 12.99, description: "Freshly baked pizza with loaded pepperoni and mozzarella cheese.", category: "Pizza", image: "images/pizza.png", status: "In Stock", prepTime: 20, isFeatured: true, tags: ["Cheesy", "Best Seller"], ratingAverage: 0, ratingCount: 0 },
    { id: 3, name: "Spaghetti Carbonara", price: 14.5, description: "Authentic Italian pasta with creamy sauce, bacon, and parmesan.", category: "Pasta", image: "images/pasta.png", status: "In Stock", prepTime: 18, isFeatured: false, tags: ["Italian", "Creamy"], ratingAverage: 0, ratingCount: 0 },
    { id: 4, name: "Refreshing Lemonade", price: 3.99, description: "Ice-cold sparkling lemonade with fresh lemon slices.", category: "Drinks", image: "images/drink.png", status: "In Stock", prepTime: 5, isFeatured: false, tags: ["Cold", "Fresh"], ratingAverage: 0, ratingCount: 0 },
];
const LOCAL_MENU_KEY = "fatfood_items";
const LOCAL_ORDERS_KEY = "fatfood_orders";
const LOCAL_REVIEWS_KEY = "fatfood_reviews";
const LOCAL_TRACKING_STEPS = ["pending", "approved", "preparing", "ready", "completed", "rejected"];

const menuContainer = document.getElementById("menuContainer");
const categoryFilters = document.getElementById("categoryFilters");
const categoryCardGrid = document.getElementById("categoryCardGrid");
const searchInput = document.getElementById("searchInput");
const featuredList = document.getElementById("featuredList");
const menuSummary = document.getElementById("menuSummary");
const heroMenuCount = document.getElementById("heroMenuCount");

const cartOpenBtn = document.getElementById("cartOpenBtn");
const mobileCartOpenBtn = document.getElementById("mobileCartOpenBtn");
const cartCloseBtn = document.getElementById("cartCloseBtn");
const cartSidebar = document.getElementById("cartSidebar");
const cartOverlay = document.getElementById("cartOverlay");
const cartItemsContainer = document.getElementById("cartItemsContainer");
const cartCount = document.getElementById("cartCount");
const cartTotalPrice = document.getElementById("cartTotalPrice");
const mobileCartCount = document.getElementById("mobileCartCount");
const mobileCartTotal = document.getElementById("mobileCartTotal");

const checkoutBtn = document.getElementById("checkoutBtn");
const checkoutModal = document.getElementById("checkoutModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const orderForm = document.getElementById("orderForm");
const successMessage = document.getElementById("successMessage");
const successTrackingText = document.getElementById("successTrackingText");
const continueShoppingBtn = document.getElementById("continueShoppingBtn");
const trackNewOrderBtn = document.getElementById("trackNewOrderBtn");

const trackingForm = document.getElementById("trackingForm");
const trackingInput = document.getElementById("trackingInput");
const trackingCard = document.getElementById("trackingCard");

const reviewsContainer = document.getElementById("reviewsContainer");
const heroOrderBtn = document.getElementById("heroOrderBtn");
const heroTrackBtn = document.getElementById("heroTrackBtn");

function currency(value) {
    return `BDT ${Number(value).toFixed(2)}`;
}

function getApiBaseUrl() {
    return (window.FATFOOD_CONFIG?.apiBaseUrl || "").replace(/\/+$/, "");
}

function buildApiUrl(path) {
    const base = getApiBaseUrl();
    return base ? `${base}${path}` : path;
}

function slugifyCategory(category) {
    return category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function categoryDisplayData(category) {
    const lookup = {
        All: { icon: "grid-outline", description: "See every dish on the menu." },
        Burgers: { icon: "fast-food-outline", description: "Juicy burgers and stacked specials." },
        Pizza: { icon: "pizza-outline", description: "Fresh baked slices and loaded toppings." },
        Pasta: { icon: "restaurant-outline", description: "Creamy, saucy, and comforting plates." },
        Drinks: { icon: "wine-outline", description: "Cold drinks and refreshing add-ons." },
        Other: { icon: "apps-outline", description: "Everything outside the main categories." },
    };
    return lookup[category] || { icon: "apps-outline", description: `Browse our ${category.toLowerCase()} options.` };
}

function normalizedCategory(item) {
    const knownCategories = ["Burgers", "Pizza", "Pasta", "Drinks"];
    return knownCategories.includes(item.category) ? item.category : "Other";
}

async function api(path, options = {}) {
    let response;
    try {
        response = await fetch(buildApiUrl(path), {
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {}),
            },
            ...options,
        });
    } catch (error) {
        throw new Error("Unable to connect to the server. Check your deployment API URL and backend status.");
    }

    const isJson = response.headers.get("content-type")?.includes("application/json");
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
        const error = new Error(payload?.error || `Server error (${response.status})`);
        error.status = response.status;
        throw error;
    }
    state.backendAvailable = true;
    return payload;
}

function ensureLocalSeedData() {
    if (!localStorage.getItem(LOCAL_MENU_KEY)) {
        localStorage.setItem(LOCAL_MENU_KEY, JSON.stringify(DEFAULT_MENU));
    }
    if (!localStorage.getItem(LOCAL_ORDERS_KEY)) {
        localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify([]));
    }
    if (!localStorage.getItem(LOCAL_REVIEWS_KEY)) {
        localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify([]));
    }
}

function activateLocalMode() {
    state.backendAvailable = false;
    ensureLocalSeedData();
}

function getLocalMenuItems() {
    ensureLocalSeedData();
    return JSON.parse(localStorage.getItem(LOCAL_MENU_KEY) || "[]");
}

function setLocalMenuItems(items) {
    localStorage.setItem(LOCAL_MENU_KEY, JSON.stringify(items));
}

function getLocalOrders() {
    ensureLocalSeedData();
    return JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) || "[]");
}

function setLocalOrders(orders) {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(orders));
}

function getLocalReviews() {
    ensureLocalSeedData();
    return JSON.parse(localStorage.getItem(LOCAL_REVIEWS_KEY) || "[]");
}

function setLocalReviews(reviews) {
    localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(reviews));
}

function mapLocalMenuItem(item) {
    return {
        ...item,
        prepTime: Number(item.prepTime ?? item.prep_time ?? 15),
        isFeatured: Boolean(item.isFeatured ?? item.is_featured),
        tags: Array.isArray(item.tags) ? item.tags : [],
        ratingAverage: Number(item.ratingAverage || 0),
        ratingCount: Number(item.ratingCount || 0),
    };
}

function refreshLocalMenuRatings() {
    const reviews = getLocalReviews();
    const orders = getLocalOrders();
    const items = getLocalMenuItems().map(mapLocalMenuItem);
    const summary = {};

    reviews.forEach((review) => {
        const order = orders.find((entry) => entry.trackingCode === review.trackingCode);
        if (!order) {
            return;
        }
        order.items.forEach((item) => {
            summary[item.id] = summary[item.id] || { total: 0, count: 0 };
            summary[item.id].total += review.rating;
            summary[item.id].count += 1;
        });
    });

    const updated = items.map((item) => {
        const itemSummary = summary[item.id];
        return {
            ...item,
            ratingAverage: itemSummary ? Number((itemSummary.total / itemSummary.count).toFixed(1)) : 0,
            ratingCount: itemSummary ? itemSummary.count : 0,
        };
    });
    setLocalMenuItems(updated);
    return updated;
}

function buildLocalMenuPayload() {
    const items = refreshLocalMenuRatings();
    return {
        items,
        categories: [...new Set(items.map((item) => item.category).filter(Boolean))],
    };
}

function createLocalOrder(payload) {
    const items = getLocalMenuItems().map(mapLocalMenuItem);
    const orders = getLocalOrders();
    const selectedItems = payload.items.map((cartItem) => {
        const menuItem = items.find((item) => item.id === cartItem.id);
        if (!menuItem) {
            throw new Error("Invalid cart items");
        }
        return {
            id: menuItem.id,
            name: menuItem.name,
            quantity: cartItem.quantity,
            price: menuItem.price,
        };
    });

    const total = selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const order = {
        id: Date.now(),
        orderCode: `ORD-${String(Date.now()).slice(-6)}`,
        trackingCode: `TRK-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
        customerName: payload.customerName,
        tableNumber: String(payload.tableNumber),
        notes: payload.notes || "",
        total: Number(total.toFixed(2)),
        status: "pending",
        reviewSubmitted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items: selectedItems,
    };
    orders.unshift(order);
    setLocalOrders(orders);
    return { order };
}

function getLocalOrderPayload(trackingCode) {
    const order = getLocalOrders().find((entry) => entry.trackingCode === trackingCode);
    if (!order) {
        throw new Error("Order not found");
    }
    return { order, trackingSteps: LOCAL_TRACKING_STEPS };
}

function submitLocalReview(trackingCode, payload) {
    const orders = getLocalOrders();
    const reviews = getLocalReviews();
    const index = orders.findIndex((entry) => entry.trackingCode === trackingCode);
    if (index === -1) {
        throw new Error("Order not found");
    }
    if (orders[index].status !== "completed") {
        throw new Error("Reviews are available after the order is completed");
    }
    if (orders[index].reviewSubmitted) {
        throw new Error("Review already submitted");
    }

    reviews.unshift({
        trackingCode,
        rating: payload.rating,
        comment: payload.comment || "",
        customerName: orders[index].customerName,
        createdAt: new Date().toISOString(),
    });
    orders[index].reviewSubmitted = true;
    orders[index].updatedAt = new Date().toISOString();
    setLocalReviews(reviews);
    setLocalOrders(orders);
    refreshLocalMenuRatings();
    return { ok: true };
}

function getLocalReviewsPayload() {
    return {
        reviews: getLocalReviews().map((review) => ({
            rating: review.rating,
            comment: review.comment,
            customerName: review.customerName,
            createdAt: review.createdAt,
        })),
    };
}

async function loadMenu() {
    let payload;
    try {
        payload = await api("/api/menu");
    } catch (error) {
        if (error.status === 404 || state.backendAvailable === null) {
            activateLocalMode();
            payload = buildLocalMenuPayload();
        } else {
            throw error;
        }
    }
    state.menuItems = payload.items.map((item) => ({
        ...item,
        displayCategory: normalizedCategory(item),
    }));
    const dynamicCategories = [...new Set(state.menuItems.map((item) => item.displayCategory))];
    state.categories = ["All", ...dynamicCategories];
    if (!state.categories.includes(state.activeCategory)) {
        state.activeCategory = "All";
    }
    renderCategoryCards();
    renderFilters();
    renderFeatured();
    renderMenu();
}

async function loadReviews() {
    let payload;
    try {
        payload = await api("/api/reviews");
    } catch (error) {
        if (error.status === 404 || state.backendAvailable === false || state.backendAvailable === null) {
            activateLocalMode();
            payload = getLocalReviewsPayload();
        } else {
            throw error;
        }
    }
    renderReviews(payload.reviews);
}

function renderFilters() {
    categoryFilters.innerHTML = "";
    state.categories.forEach((category) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `filter-btn ${state.activeCategory === category ? "active" : ""}`;
        button.textContent = category;
        button.addEventListener("click", () => {
            setActiveCategory(category);
        });
        categoryFilters.appendChild(button);
    });
}

function renderCategoryCards() {
    categoryCardGrid.innerHTML = "";
    state.categories.forEach((category) => {
        const count = category === "All"
            ? state.menuItems.length
            : state.menuItems.filter((item) => item.displayCategory === category).length;
        const { icon, description } = categoryDisplayData(category);

        const card = document.createElement("button");
        card.type = "button";
        card.className = `category-card ${state.activeCategory === category ? "active" : ""}`;
        card.innerHTML = `
            <span class="category-icon">
                <ion-icon name="${icon}"></ion-icon>
            </span>
            <strong>${category}</strong>
            <p>${description}</p>
            <span class="category-count">${count} item${count === 1 ? "" : "s"}</span>
        `;
        card.addEventListener("click", () => {
            setActiveCategory(category);
            document.getElementById("menu").scrollIntoView({ behavior: "smooth", block: "start" });
        });
        categoryCardGrid.appendChild(card);
    });
}

function setActiveCategory(category) {
    state.activeCategory = category;
    renderCategoryCards();
    renderFilters();
    renderMenu();
}

function filteredMenuItems() {
    return state.menuItems.filter((item) => {
        const categoryMatch = state.activeCategory === "All" || item.displayCategory === state.activeCategory;
        const query = state.searchTerm.trim().toLowerCase();
        const searchMatch =
            !query ||
            item.name.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query) ||
            item.tags.some((tag) => tag.toLowerCase().includes(query));
        return categoryMatch && searchMatch;
    });
}

function renderFeatured() {
    const featuredItems = state.menuItems.filter((item) => item.isFeatured).slice(0, 3);
    featuredList.innerHTML = "";
    if (!featuredItems.length) {
        featuredList.innerHTML = '<div class="empty-state">Featured items will appear here once the admin marks them.</div>';
        return;
    }

    featuredItems.forEach((item) => {
        const card = document.createElement("div");
        card.className = "featured-card";
        card.innerHTML = `
            <img src="${item.image}" alt="${item.name}">
            <div>
                <strong>${item.name}</strong>
                <span>${item.category} • ${item.prepTime} min</span>
            </div>
            <b>${currency(item.price)}</b>
        `;
        featuredList.appendChild(card);
    });
}

function renderMenu() {
    const items = filteredMenuItems();
    menuContainer.innerHTML = "";
    menuSummary.textContent = `${items.length} item${items.length === 1 ? "" : "s"} shown`;
    heroMenuCount.textContent = state.menuItems.length;

    if (!items.length) {
        menuContainer.innerHTML = '<div class="empty-state">No dishes match your search right now.</div>';
        return;
    }

    items.forEach((item) => {
        const tags = item.tags.map((tag) => `<span class="pill">${tag}</span>`).join("");
        const rating = item.ratingCount ? `⭐ ${item.ratingAverage} (${item.ratingCount})` : "New item";
        const buttonHtml =
            item.status === "In Stock"
                ? `<button class="add-btn" type="button" data-id="${item.id}">
                        <ion-icon name="add-outline"></ion-icon>
                    </button>`
                : `<span class="status-badge status-${item.status.toLowerCase().replace(/\s+/g, "-")}">${item.status}</span>`;

        const card = document.createElement("article");
        card.className = "food-card";
        card.innerHTML = `
            <div class="food-img-container">
                <img src="${item.image}" alt="${item.name}" class="food-img">
            </div>
            <div class="food-info">
                <div class="food-topline">
                    <span class="pill subtle">${item.displayCategory}</span>
                    <span class="rating-text">${rating}</span>
                </div>
                <h3 class="food-title">${item.name}</h3>
                <p class="food-desc">${item.description}</p>
                <div class="food-meta">
                    <span>${item.prepTime} min</span>
                    <span>${item.isFeatured ? "Featured" : "Standard"}</span>
                </div>
                <div class="food-tags">${tags}</div>
                <div class="food-bottom">
                    <span class="food-price">${currency(item.price)}</span>
                    ${buttonHtml}
                </div>
            </div>
        `;
        menuContainer.appendChild(card);
    });

    menuContainer.querySelectorAll(".add-btn").forEach((button) => {
        button.addEventListener("click", () => addToCart(Number(button.dataset.id)));
    });
}

function persistCart() {
    localStorage.setItem("fatfood_cart", JSON.stringify(state.cart));
}

function addToCart(itemId) {
    const existing = state.cart.find((item) => item.id === itemId);
    if (existing) {
        existing.quantity += 1;
    } else {
        state.cart.push({ id: itemId, quantity: 1 });
    }
    persistCart();
    updateCartUI();
}

function changeQuantity(index, delta) {
    state.cart[index].quantity += delta;
    if (state.cart[index].quantity <= 0) {
        state.cart.splice(index, 1);
    }
    persistCart();
    updateCartUI();
}

function removeFromCart(index) {
    state.cart.splice(index, 1);
    persistCart();
    updateCartUI();
}

function updateCartUI() {
    cartItemsContainer.innerHTML = "";
    let count = 0;
    let total = 0;

    if (!state.cart.length) {
        cartItemsContainer.innerHTML = '<div class="empty-cart-msg">Your cart is empty.</div>';
        checkoutBtn.disabled = true;
    } else {
        state.cart.forEach((cartItem, index) => {
            const item = state.menuItems.find((entry) => entry.id === cartItem.id);
            if (!item) {
                return;
            }

            count += cartItem.quantity;
            total += item.price * cartItem.quantity;

            const row = document.createElement("div");
            row.className = "cart-item";
            row.innerHTML = `
                <img src="${item.image}" alt="${item.name}">
                <div class="item-details">
                    <div class="item-title">${item.name}</div>
                    <div class="item-price">${currency(item.price * cartItem.quantity)}</div>
                    <div class="quantity-controls">
                        <button class="qty-btn" type="button" data-index="${index}" data-delta="-1">-</button>
                        <span>${cartItem.quantity}</span>
                        <button class="qty-btn" type="button" data-index="${index}" data-delta="1">+</button>
                    </div>
                </div>
                <button class="remove-btn" type="button" data-index="${index}">
                    <ion-icon name="trash-outline"></ion-icon>
                </button>
            `;
            cartItemsContainer.appendChild(row);
        });
        checkoutBtn.disabled = false;
    }

    cartCount.textContent = count;
    cartTotalPrice.textContent = currency(total);
    mobileCartCount.textContent = `${count} item${count === 1 ? "" : "s"}`;
    mobileCartTotal.textContent = currency(total);

    cartItemsContainer.querySelectorAll(".qty-btn").forEach((button) => {
        button.addEventListener("click", () => changeQuantity(Number(button.dataset.index), Number(button.dataset.delta)));
    });

    cartItemsContainer.querySelectorAll(".remove-btn").forEach((button) => {
        button.addEventListener("click", () => removeFromCart(Number(button.dataset.index)));
    });
}

function openCart() {
    cartSidebar.classList.add("active");
    cartOverlay.classList.add("active");
}

function closeCart() {
    cartSidebar.classList.remove("active");
    cartOverlay.classList.remove("active");
}

function openCheckout() {
    if (!state.cart.length) {
        return;
    }
    closeCart();
    checkoutModal.classList.add("active");
    orderForm.style.display = "grid";
    successMessage.classList.remove("active");
}

function closeCheckout() {
    checkoutModal.classList.remove("active");
}

function saveTrackingCode(code) {
    state.trackedCode = code;
    localStorage.setItem("fatfood_tracking_code", code);
    trackingInput.value = code;
}

function renderTracking(order, steps) {
    state.trackedOrder = order;
    state.trackingSteps = steps;

    const currentStepIndex = steps.indexOf(order.status);
    const timeline = steps
        .map((step, index) => {
            const active = index <= currentStepIndex ? "active" : "";
            const label = step.charAt(0).toUpperCase() + step.slice(1);
            return `<div class="timeline-step ${active}">
                <span class="timeline-dot"></span>
                <strong>${label}</strong>
            </div>`;
        })
        .join("");

    const items = order.items.map((item) => `<li>${item.quantity}x ${item.name}</li>`).join("");
    const reviewEligible = order.status === "completed" && !order.reviewSubmitted;
    const reviewSection = reviewEligible
        ? `
            <form class="review-form" id="reviewForm">
                <h3>Rate your meal</h3>
                <label for="reviewRating">Rating</label>
                <select id="reviewRating" required>
                    <option value="5">5 - Excellent</option>
                    <option value="4">4 - Very good</option>
                    <option value="3">3 - Good</option>
                    <option value="2">2 - Fair</option>
                    <option value="1">1 - Poor</option>
                </select>
                <label for="reviewComment">Comment</label>
                <textarea id="reviewComment" rows="3" placeholder="Tell us what stood out"></textarea>
                <button class="btn" type="submit">Submit review</button>
            </form>
        `
        : order.reviewSubmitted
            ? '<div class="success-banner">Thanks for leaving a review for this order.</div>'
            : "";

    trackingCard.innerHTML = `
        <div class="tracking-header">
            <div>
                <span class="eyebrow">Tracking code</span>
                <h3>${order.trackingCode}</h3>
            </div>
            <span class="status-badge status-${order.status}">${order.status}</span>
        </div>
        <div class="tracking-grid">
            <div>
                <strong>Order code</strong>
                <p>${order.orderCode}</p>
            </div>
            <div>
                <strong>Customer</strong>
                <p>${order.customerName}</p>
            </div>
            <div>
                <strong>Table</strong>
                <p>${order.tableNumber}</p>
            </div>
            <div>
                <strong>Total</strong>
                <p>${currency(order.total)}</p>
            </div>
        </div>
        <div class="timeline">${timeline}</div>
        <div class="tracking-items">
            <strong>Items</strong>
            <ul>${items}</ul>
        </div>
        ${order.notes ? `<p class="helper-text">Notes: ${order.notes}</p>` : ""}
        ${reviewSection}
    `;

    const reviewForm = document.getElementById("reviewForm");
    if (reviewForm) {
        reviewForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            try {
                const reviewPayload = {
                    rating: Number(document.getElementById("reviewRating").value),
                    comment: document.getElementById("reviewComment").value,
                };
                if (state.backendAvailable === false) {
                    submitLocalReview(order.trackingCode, reviewPayload);
                } else {
                    await api(`/api/orders/${order.trackingCode}/review`, {
                        method: "POST",
                        body: JSON.stringify(reviewPayload),
                    });
                }
                await Promise.all([trackOrder(order.trackingCode), loadReviews(), loadMenu()]);
            } catch (error) {
                if (error.status === 404 || state.backendAvailable === null) {
                    try {
                        activateLocalMode();
                        submitLocalReview(order.trackingCode, {
                            rating: Number(document.getElementById("reviewRating").value),
                            comment: document.getElementById("reviewComment").value,
                        });
                        await Promise.all([trackOrder(order.trackingCode), loadReviews(), loadMenu()]);
                    } catch (localError) {
                        alert(localError.message);
                    }
                } else {
                    alert(error.message);
                }
            }
        });
    }
}

async function trackOrder(code) {
    if (!code) {
        return;
    }
    try {
        const payload = state.backendAvailable === false
            ? getLocalOrderPayload(code)
            : await api(`/api/orders/${encodeURIComponent(code)}`);
        saveTrackingCode(code);
        renderTracking(payload.order, payload.trackingSteps);
    } catch (error) {
        if (error.status === 404 || state.backendAvailable === null) {
            try {
                activateLocalMode();
                const payload = getLocalOrderPayload(code);
                saveTrackingCode(code);
                renderTracking(payload.order, payload.trackingSteps);
            } catch (localError) {
                trackingCard.innerHTML = `<div class="empty-state">${localError.message}</div>`;
            }
        } else {
            trackingCard.innerHTML = `<div class="empty-state">${error.message}</div>`;
        }
    }
}

function startTrackingPolling() {
    if (state.trackingIntervalId) {
        clearInterval(state.trackingIntervalId);
    }
    state.trackingIntervalId = setInterval(() => {
        if (state.trackedCode) {
            trackOrder(state.trackedCode);
        }
    }, 5000);
}

function renderReviews(reviews) {
    reviewsContainer.innerHTML = "";
    if (!reviews.length) {
        reviewsContainer.innerHTML = '<div class="empty-state">Completed orders will start appearing here as reviews come in.</div>';
        return;
    }

    reviews.forEach((review) => {
        const card = document.createElement("article");
        card.className = "review-card";
        card.innerHTML = `
            <div class="review-stars">${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}</div>
            <p>${review.comment || "Great food and smooth ordering experience."}</p>
            <strong>${review.customerName}</strong>
        `;
        reviewsContainer.appendChild(card);
    });
}

searchInput.addEventListener("input", (event) => {
    state.searchTerm = event.target.value;
    renderMenu();
});

cartOpenBtn.addEventListener("click", openCart);
mobileCartOpenBtn.addEventListener("click", openCart);
cartCloseBtn.addEventListener("click", closeCart);
cartOverlay.addEventListener("click", closeCart);
checkoutBtn.addEventListener("click", openCheckout);
closeModalBtn.addEventListener("click", closeCheckout);
continueShoppingBtn.addEventListener("click", closeCheckout);
trackNewOrderBtn.addEventListener("click", () => {
    closeCheckout();
    document.getElementById("tracking").scrollIntoView({ behavior: "smooth" });
    if (state.trackedCode) {
        trackOrder(state.trackedCode);
    }
});

heroOrderBtn.addEventListener("click", () => document.getElementById("menu").scrollIntoView({ behavior: "smooth" }));
heroTrackBtn.addEventListener("click", () => document.getElementById("tracking").scrollIntoView({ behavior: "smooth" }));

trackingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = trackingInput.value.trim().toUpperCase();
    if (code) {
        trackOrder(code);
    }
});

orderForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
        const orderInput = {
            customerName: document.getElementById("customerName").value,
            tableNumber: document.getElementById("tableNumber").value,
            notes: document.getElementById("orderNotes").value,
            items: state.cart,
        };
        let payload;
        if (state.backendAvailable === false) {
            payload = createLocalOrder(orderInput);
        } else {
            try {
                payload = await api("/api/orders", {
                    method: "POST",
                    body: JSON.stringify(orderInput),
                });
            } catch (error) {
                if (error.status === 404 || state.backendAvailable === null) {
                    activateLocalMode();
                    payload = createLocalOrder(orderInput);
                } else {
                    throw error;
                }
            }
        }

        const order = payload.order;
        state.cart = [];
        persistCart();
        updateCartUI();
        saveTrackingCode(order.trackingCode);
        await trackOrder(order.trackingCode);

        orderForm.reset();
        orderForm.style.display = "none";
        successTrackingText.textContent = `Tracking code: ${order.trackingCode} • Order code: ${order.orderCode}`;
        successMessage.classList.add("active");
    } catch (error) {
        alert(error.message);
    }
});

async function init() {
    try {
        await Promise.all([loadMenu(), loadReviews()]);
        updateCartUI();
        startTrackingPolling();
        if (state.trackedCode) {
            await trackOrder(state.trackedCode);
        }
    } catch (error) {
        menuContainer.innerHTML = `<div class="empty-state">${error.message}</div>`;
    }
}

window.addEventListener("storage", (event) => {
    if (state.backendAvailable === false || state.backendAvailable === null) {
        if ([LOCAL_MENU_KEY, LOCAL_ORDERS_KEY, LOCAL_REVIEWS_KEY].includes(event.key)) {
            loadMenu().catch(() => {});
            loadReviews().catch(() => {});
            if (state.trackedCode) {
                trackOrder(state.trackedCode).catch(() => {});
            }
        }
    }
});

init();
