const adminState = {
    token: localStorage.getItem("fatfood_admin_token") || "",
    orders: [],
    menuItems: [],
    reviews: [],
    refreshTimer: null,
    backendAvailable: null,
};

const LOCAL_ADMIN_FLAG = "fatfood_admin_logged_in";
const LOCAL_MENU_KEY = "fatfood_items";
const LOCAL_ORDERS_KEY = "fatfood_orders";
const LOCAL_REVIEWS_KEY = "fatfood_reviews";
const DEFAULT_MENU = [
    { id: 1, name: "Classic Cheeseburger", price: 8.99, description: "Juicy beef patty with melted cheese, lettuce, and tomato.", category: "Burgers", image: "images/burger.png", status: "In Stock", prepTime: 15, isFeatured: true, tags: ["Beef", "Popular"], ratingAverage: 5, ratingCount: 2 },
    { id: 2, name: "Pepperoni Pizza", price: 12.99, description: "Freshly baked pizza with loaded pepperoni and mozzarella cheese.", category: "Pizza", image: "images/pizza.png", status: "In Stock", prepTime: 20, isFeatured: true, tags: ["Cheesy", "Best Seller"], ratingAverage: 0, ratingCount: 0 },
    { id: 3, name: "Spaghetti Carbonara", price: 14.5, description: "Authentic Italian pasta with creamy sauce, bacon, and parmesan.", category: "Pasta", image: "images/pasta.png", status: "In Stock", prepTime: 18, isFeatured: false, tags: ["Italian", "Creamy"], ratingAverage: 0, ratingCount: 0 },
    { id: 4, name: "Refreshing Lemonade", price: 3.99, description: "Ice-cold sparkling lemonade with fresh lemon slices.", category: "Drinks", image: "images/drink.png", status: "In Stock", prepTime: 5, isFeatured: false, tags: ["Cold", "Fresh"], ratingAverage: 0, ratingCount: 0 },
];

const loginOverlay = document.getElementById("loginOverlay");
const loginForm = document.getElementById("loginForm");
const adminUsername = document.getElementById("adminUsername");
const adminPassword = document.getElementById("adminPassword");
const loginError = document.getElementById("loginError");
const logoutBtn = document.getElementById("logoutBtn");

const statOrders = document.getElementById("statOrders");
const statPending = document.getElementById("statPending");
const statCompleted = document.getElementById("statCompleted");
const statRevenue = document.getElementById("statRevenue");
const statMenu = document.getElementById("statMenu");
const statReviews = document.getElementById("statReviews");

const ordersContainer = document.getElementById("ordersContainer");
const menuContainerAdmin = document.getElementById("menuContainerAdmin");
const reviewsAdminContainer = document.getElementById("reviewsAdminContainer");

const tabBtns = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

const foodModal = document.getElementById("foodModal");
const closeFoodModal = document.getElementById("closeFoodModal");
const addFoodBtn = document.getElementById("addFoodBtn");
const foodForm = document.getElementById("foodForm");
const foodImageFile = document.getElementById("foodImageFile");
const foodImagePreview = document.getElementById("foodImagePreview");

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

async function adminApi(path, options = {}) {
    let response;
    try {
        response = await fetch(buildApiUrl(path), {
            headers: {
                "Content-Type": "application/json",
                ...(adminState.token ? { Authorization: `Bearer ${adminState.token}` } : {}),
                ...(options.headers || {}),
            },
            ...options,
        });
    } catch (error) {
        throw new Error("Unable to connect to the server. Check your backend URL and make sure the API is running.");
    }

    const isJson = response.headers.get("content-type")?.includes("application/json");
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
        const error = new Error(payload?.error || `Server error (${response.status})`);
        error.status = response.status;
        throw error;
    }
    adminState.backendAvailable = true;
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
    adminState.backendAvailable = false;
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

function updateLocalRatings() {
    const reviews = getLocalReviews();
    const orders = getLocalOrders();
    const items = getLocalMenuItems();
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

    const updatedItems = items.map((item) => {
        const result = summary[item.id];
        return {
            ...item,
            prepTime: Number(item.prepTime ?? 15),
            isFeatured: Boolean(item.isFeatured),
            tags: Array.isArray(item.tags) ? item.tags : String(item.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
            ratingAverage: result ? Number((result.total / result.count).toFixed(1)) : 0,
            ratingCount: result ? result.count : 0,
        };
    });

    setLocalMenuItems(updatedItems);
    return updatedItems;
}

function buildLocalDashboard() {
    const orders = getLocalOrders();
    const menuItems = updateLocalRatings();
    const reviews = getLocalReviews().map((review) => {
        const order = orders.find((entry) => entry.trackingCode === review.trackingCode);
        return {
            id: review.createdAt,
            rating: review.rating,
            comment: review.comment,
            customerName: review.customerName,
            orderCode: order?.orderCode || "Order",
            createdAt: review.createdAt,
        };
    });
    const revenue = orders.filter((order) => order.status !== "rejected").reduce((sum, order) => sum + Number(order.total), 0);

    return {
        orders,
        menuItems,
        reviews,
        stats: {
            totalOrders: orders.length,
            pendingOrders: orders.filter((order) => ["pending", "approved", "preparing", "ready"].includes(order.status)).length,
            completedOrders: orders.filter((order) => order.status === "completed").length,
            revenue: Number(revenue.toFixed(2)),
            menuItems: menuItems.length,
            reviews: reviews.length,
        },
    };
}

function isLocalAdminSession() {
    return localStorage.getItem(LOCAL_ADMIN_FLAG) === "true";
}

function syncLocalDashboardIfNeeded(changedKey) {
    if (adminState.backendAvailable === false || isLocalAdminSession()) {
        if ([LOCAL_ORDERS_KEY, LOCAL_MENU_KEY, LOCAL_REVIEWS_KEY, LOCAL_ADMIN_FLAG].includes(changedKey)) {
            refreshDashboard().catch((error) => console.error(error));
        }
    }
}

function showDashboard() {
    loginOverlay.style.display = "none";
}

function showLogin() {
    loginOverlay.style.display = "flex";
}

function updateStats(stats) {
    statOrders.textContent = stats.totalOrders;
    statPending.textContent = stats.pendingOrders;
    statCompleted.textContent = stats.completedOrders;
    statRevenue.textContent = currency(stats.revenue);
    statMenu.textContent = stats.menuItems;
    statReviews.textContent = stats.reviews;
}

function renderOrders() {
    ordersContainer.innerHTML = "";
    if (!adminState.orders.length) {
        ordersContainer.innerHTML = '<div class="empty-state">No orders yet. New orders will appear here automatically.</div>';
        return;
    }

    adminState.orders.forEach((order) => {
        const actions = [];
        if (order.status === "pending") {
            actions.push(["approved", "Approve"]);
            actions.push(["rejected", "Reject"]);
        }
        if (order.status === "approved") {
            actions.push(["preparing", "Start preparing"]);
        }
        if (order.status === "preparing") {
            actions.push(["ready", "Mark ready"]);
        }
        if (order.status === "ready") {
            actions.push(["completed", "Mark completed"]);
        }

        const card = document.createElement("article");
        card.className = "admin-card";
        card.innerHTML = `
            <div class="card-main">
                <div class="card-head">
                    <div>
                        <h3>${order.orderCode}</h3>
                        <span class="subtle-text">${new Date(order.createdAt).toLocaleString()}</span>
                    </div>
                    <span class="badge status-${order.status}">${order.status}</span>
                </div>
                <div class="meta-grid">
                    <div><strong>Tracking</strong><span>${order.trackingCode}</span></div>
                    <div><strong>Customer</strong><span>${order.customerName}</span></div>
                    <div><strong>Table</strong><span>${order.tableNumber}</span></div>
                    <div><strong>Total</strong><span>${currency(order.total)}</span></div>
                </div>
                <div class="item-list">${order.items.map((item) => `<span>${item.quantity}x ${item.name}</span>`).join("")}</div>
                ${order.notes ? `<p class="notes">Notes: ${order.notes}</p>` : ""}
            </div>
            <div class="card-actions">
                ${actions.map(([status, label]) => `<button type="button" class="action-btn" data-order-id="${order.id}" data-status="${status}">${label}</button>`).join("") || '<span class="subtle-text">No further action</span>'}
            </div>
        `;
        ordersContainer.appendChild(card);
    });

    ordersContainer.querySelectorAll(".action-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            try {
                if (adminState.backendAvailable === false) {
                    const orders = getLocalOrders();
                    const index = orders.findIndex((order) => String(order.id) === String(button.dataset.orderId));
                    if (index > -1) {
                        orders[index].status = button.dataset.status;
                        orders[index].updatedAt = new Date().toISOString();
                        setLocalOrders(orders);
                    }
                } else {
                    await adminApi(`/api/admin/orders/${button.dataset.orderId}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: button.dataset.status }),
                    });
                }
                await refreshDashboard();
            } catch (error) {
                if (error.status === 404 || adminState.backendAvailable === null) {
                    activateLocalMode();
                    const orders = getLocalOrders();
                    const index = orders.findIndex((order) => String(order.id) === String(button.dataset.orderId));
                    if (index > -1) {
                        orders[index].status = button.dataset.status;
                        orders[index].updatedAt = new Date().toISOString();
                        setLocalOrders(orders);
                        await refreshDashboard();
                    }
                } else {
                    alert(error.message);
                }
            }
        });
    });
}

function renderMenuItems() {
    menuContainerAdmin.innerHTML = "";
    if (!adminState.menuItems.length) {
        menuContainerAdmin.innerHTML = '<div class="empty-state">No menu items found.</div>';
        return;
    }

    adminState.menuItems.forEach((item) => {
        const card = document.createElement("article");
        card.className = "admin-card";
        card.innerHTML = `
            <div class="food-row">
                <img src="${item.image}" alt="${item.name}">
                <div class="card-main">
                    <div class="card-head">
                        <div>
                            <h3>${item.name}</h3>
                            <span class="subtle-text">${item.category} • ${item.prepTime} min</span>
                        </div>
                        <span class="badge status-${item.status.toLowerCase().replace(/\s+/g, "-")}">${item.status}</span>
                    </div>
                    <p>${item.description}</p>
                    <div class="item-list">
                        ${item.tags.map((tag) => `<span>${tag}</span>`).join("")}
                        <span>${item.isFeatured ? "Featured" : "Standard"}</span>
                        <span>${currency(item.price)}</span>
                        <span>${item.ratingCount ? `⭐ ${item.ratingAverage} (${item.ratingCount})` : "No ratings yet"}</span>
                    </div>
                </div>
            </div>
            <div class="card-actions">
                <button type="button" class="action-btn secondary-btn" data-edit-id="${item.id}">Edit</button>
                <button type="button" class="action-btn danger-btn" data-delete-id="${item.id}">Delete</button>
            </div>
        `;
        menuContainerAdmin.appendChild(card);
    });

    menuContainerAdmin.querySelectorAll("[data-edit-id]").forEach((button) => {
        button.addEventListener("click", () => openEditModal(Number(button.dataset.editId)));
    });

    menuContainerAdmin.querySelectorAll("[data-delete-id]").forEach((button) => {
        button.addEventListener("click", async () => {
            const itemId = Number(button.dataset.deleteId);
            if (!confirm("Delete this menu item?")) {
                return;
            }
            try {
                if (adminState.backendAvailable === false) {
                    setLocalMenuItems(getLocalMenuItems().filter((item) => item.id !== itemId));
                } else {
                    await adminApi(`/api/admin/menu/${itemId}`, { method: "DELETE" });
                }
                await refreshDashboard();
            } catch (error) {
                if (error.status === 404 || adminState.backendAvailable === null) {
                    activateLocalMode();
                    setLocalMenuItems(getLocalMenuItems().filter((item) => item.id !== itemId));
                    await refreshDashboard();
                } else {
                    alert(error.message);
                }
            }
        });
    });
}

function renderReviews() {
    reviewsAdminContainer.innerHTML = "";
    if (!adminState.reviews.length) {
        reviewsAdminContainer.innerHTML = '<div class="empty-state">Completed orders with feedback will appear here.</div>';
        return;
    }

    adminState.reviews.forEach((review) => {
        const card = document.createElement("article");
        card.className = "admin-card review-card";
        card.innerHTML = `
            <div class="card-main">
                <div class="card-head">
                    <div>
                        <h3>${review.customerName}</h3>
                        <span class="subtle-text">${review.orderCode}</span>
                    </div>
                    <span class="badge rating-badge">${"★".repeat(review.rating)}</span>
                </div>
                <p>${review.comment || "No written comment."}</p>
            </div>
        `;
        reviewsAdminContainer.appendChild(card);
    });
}

async function refreshDashboard() {
    let dashboard;
    try {
        if (adminState.backendAvailable === false) {
            dashboard = buildLocalDashboard();
        } else {
            const [dashboardPayload, reviewsPayload] = await Promise.all([
                adminApi("/api/admin/dashboard"),
                adminApi("/api/admin/reviews"),
            ]);
            dashboard = {
                orders: dashboardPayload.orders,
                menuItems: dashboardPayload.menuItems,
                reviews: reviewsPayload.reviews,
                stats: dashboardPayload.stats,
            };
        }
    } catch (error) {
        if (error.status === 404 || adminState.backendAvailable === null) {
            activateLocalMode();
            dashboard = buildLocalDashboard();
        } else {
            throw error;
        }
    }

    adminState.orders = dashboard.orders;
    adminState.menuItems = dashboard.menuItems;
    adminState.reviews = dashboard.reviews;
    updateStats(dashboard.stats);
    renderOrders();
    renderMenuItems();
    renderReviews();
}

function startAutoRefresh() {
    if (adminState.refreshTimer) {
        clearInterval(adminState.refreshTimer);
    }
    adminState.refreshTimer = setInterval(async () => {
        try {
            await refreshDashboard();
        } catch (error) {
            console.error(error);
        }
    }, 5000);
}

function resetFoodForm() {
    foodForm.reset();
    document.getElementById("foodId").value = "";
    document.getElementById("foodImage").value = "";
    foodImagePreview.removeAttribute("src");
    foodImagePreview.style.display = "none";
}

function openCreateModal() {
    resetFoodForm();
    document.getElementById("modalTitle").textContent = "Add menu item";
    document.getElementById("foodPrepTime").value = "15";
    foodModal.classList.add("active");
}

function openEditModal(itemId) {
    const item = adminState.menuItems.find((entry) => entry.id === itemId);
    if (!item) {
        return;
    }

    document.getElementById("modalTitle").textContent = "Edit menu item";
    document.getElementById("foodId").value = item.id;
    document.getElementById("foodName").value = item.name;
    document.getElementById("foodPrice").value = item.price;
    document.getElementById("foodPrepTime").value = item.prepTime;
    document.getElementById("foodCategory").value = item.category;
    document.getElementById("foodStatus").value = item.status;
    document.getElementById("foodTags").value = item.tags.join(", ");
    document.getElementById("foodFeatured").checked = item.isFeatured;
    document.getElementById("foodImage").value = item.image;
    document.getElementById("foodDesc").value = item.description;
    foodImagePreview.src = item.image;
    foodImagePreview.style.display = "block";
    foodModal.classList.add("active");
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.style.display = "none";

    try {
        if (adminState.backendAvailable === false) {
            if (adminUsername.value !== "admin" || adminPassword.value !== "admin123") {
                throw new Error("Invalid credentials");
            }
            localStorage.setItem(LOCAL_ADMIN_FLAG, "true");
        } else {
            const payload = await adminApi("/api/admin/login", {
                method: "POST",
                body: JSON.stringify({
                    username: adminUsername.value,
                    password: adminPassword.value,
                }),
            });
            adminState.token = payload.token;
            localStorage.setItem("fatfood_admin_token", payload.token);
        }
        showDashboard();
        await refreshDashboard();
        startAutoRefresh();
    } catch (error) {
        if (error.status === 404 || adminState.backendAvailable === null) {
            try {
                activateLocalMode();
                if (adminUsername.value !== "admin" || adminPassword.value !== "admin123") {
                    throw new Error("Invalid credentials");
                }
                localStorage.setItem(LOCAL_ADMIN_FLAG, "true");
                showDashboard();
                await refreshDashboard();
                startAutoRefresh();
                loginError.style.display = "none";
                return;
            } catch (localError) {
                loginError.textContent = localError.message === "Invalid credentials"
                    ? "Invalid username or password."
                    : localError.message;
            }
        } else if (error.message === "Invalid credentials") {
            loginError.textContent = "Invalid username or password.";
        } else {
            loginError.textContent = error.message;
        }
        loginError.style.display = "block";
    }
});

logoutBtn.addEventListener("click", async () => {
    try {
        if (adminState.backendAvailable !== false && adminState.token) {
            await adminApi("/api/admin/logout", { method: "POST" });
        }
    } catch (error) {
        console.error(error);
    } finally {
        adminState.token = "";
        localStorage.removeItem("fatfood_admin_token");
        localStorage.removeItem(LOCAL_ADMIN_FLAG);
        showLogin();
    }
});

tabBtns.forEach((button) => {
    button.addEventListener("click", () => {
        tabBtns.forEach((entry) => entry.classList.remove("active"));
        tabContents.forEach((entry) => entry.classList.remove("active"));
        button.classList.add("active");
        document.getElementById(button.dataset.target).classList.add("active");
    });
});

addFoodBtn.addEventListener("click", openCreateModal);
closeFoodModal.addEventListener("click", () => foodModal.classList.remove("active"));

foodImageFile.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) {
        return;
    }
    const reader = new FileReader();
    reader.onload = ({ target }) => {
        document.getElementById("foodImage").value = target.result;
        foodImagePreview.src = target.result;
        foodImagePreview.style.display = "block";
    };
    reader.readAsDataURL(file);
});

foodForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const itemId = document.getElementById("foodId").value;

    const payload = {
        name: document.getElementById("foodName").value,
        price: document.getElementById("foodPrice").value,
        prepTime: document.getElementById("foodPrepTime").value,
        category: document.getElementById("foodCategory").value,
        status: document.getElementById("foodStatus").value,
        tags: document.getElementById("foodTags").value,
        isFeatured: document.getElementById("foodFeatured").checked,
        image: document.getElementById("foodImage").value,
        description: document.getElementById("foodDesc").value,
    };

    try {
        if (adminState.backendAvailable === false) {
            const items = getLocalMenuItems();
            const preparedItem = {
                id: itemId ? Number(itemId) : Date.now(),
                name: payload.name,
                price: Number(payload.price),
                prepTime: Number(payload.prepTime),
                category: payload.category,
                status: payload.status,
                tags: String(payload.tags).split(",").map((tag) => tag.trim()).filter(Boolean),
                isFeatured: Boolean(payload.isFeatured),
                image: payload.image,
                description: payload.description,
            };

            if (itemId) {
                const index = items.findIndex((item) => item.id === Number(itemId));
                if (index > -1) {
                    items[index] = { ...items[index], ...preparedItem };
                }
            } else {
                items.unshift(preparedItem);
            }
            setLocalMenuItems(items);
        } else {
            await adminApi(itemId ? `/api/admin/menu/${itemId}` : "/api/admin/menu", {
                method: itemId ? "PUT" : "POST",
                body: JSON.stringify(payload),
            });
        }
        foodModal.classList.remove("active");
        await refreshDashboard();
    } catch (error) {
        if (error.status === 404 || adminState.backendAvailable === null) {
            activateLocalMode();
            const items = getLocalMenuItems();
            const preparedItem = {
                id: itemId ? Number(itemId) : Date.now(),
                name: payload.name,
                price: Number(payload.price),
                prepTime: Number(payload.prepTime),
                category: payload.category,
                status: payload.status,
                tags: String(payload.tags).split(",").map((tag) => tag.trim()).filter(Boolean),
                isFeatured: Boolean(payload.isFeatured),
                image: payload.image,
                description: payload.description,
            };
            if (itemId) {
                const index = items.findIndex((item) => item.id === Number(itemId));
                if (index > -1) {
                    items[index] = { ...items[index], ...preparedItem };
                }
            } else {
                items.unshift(preparedItem);
            }
            setLocalMenuItems(items);
            foodModal.classList.remove("active");
            await refreshDashboard();
        } else {
            alert(error.message);
        }
    }
});

async function init() {
    if (!adminState.token && !isLocalAdminSession()) {
        showLogin();
        return;
    }

    try {
        if (isLocalAdminSession() && !adminState.token) {
            activateLocalMode();
        }
        showDashboard();
        await refreshDashboard();
        startAutoRefresh();
    } catch (error) {
        if (isLocalAdminSession()) {
            activateLocalMode();
            showDashboard();
            try {
                await refreshDashboard();
                startAutoRefresh();
                return;
            } catch (localError) {
                console.error(localError);
            }
        }
        adminState.token = "";
        localStorage.removeItem("fatfood_admin_token");
        localStorage.removeItem(LOCAL_ADMIN_FLAG);
        showLogin();
    }
}

window.addEventListener("storage", (event) => {
    syncLocalDashboardIfNeeded(event.key);
});

init();
