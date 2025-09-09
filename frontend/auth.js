function getLoggedUser() {
    const s = localStorage.getItem('loggedInUser');
    if (!s) return null;
    try { return JSON.parse(s); } catch (e) { return null; }
}

function requireAuth(redirectTo = 'index.html') {
    const user = getLoggedUser();
    if (!user) {
        window.location.href = redirectTo;
        return false;
    }
    return true;
}

// Async version: validates local storage and optionally checks server connectivity
async function requireAuthAsync(redirectTo = 'index.html') {
    const user = getLoggedUser();
    if (!user) {
        window.location.href = redirectTo;
        return false;
    }
    // try a lightweight server ping to confirm backend availability
    try {
        const res = await fetch('/api/ping');
        if (!res.ok) throw new Error('Server ping failed');
        const data = await res.json();
        if (!data || data.db === false) {
            // DB not healthy — force re-login
            localStorage.removeItem('loggedInUser');
            window.location.href = redirectTo;
            return false;
        }
        return true;
    } catch (err) {
        // If ping fails, still allow local auth (app can be used offline)
        return true;
    }
}

// Guard page by user's work_page or allowedPages list (array of filenames)
function guardPage(allowedPages = []) {
    const user = getLoggedUser();
    if (!user) { window.location.href = 'index.html'; return false; }
    if (!allowedPages || allowedPages.length === 0) return true;
    // if user's work_page is set and matches allowed list, allow
    if (user.work_page && allowedPages.includes(user.work_page)) return true;
    // otherwise redirect to user's work_page if available, or deny
    if (user.work_page) { window.location.href = user.work_page; return false; }
    window.location.href = 'index.html';
    return false;
}

function ensureAuthUI(elementId) {
    const user = getLoggedUser();
    if (!user) return;
    const el = document.getElementById(elementId);
    if (el) el.textContent = 'مرحباً، ' + (user.name || user.username || '');
}

function saveUserAndRedirect(user) {
    localStorage.setItem('loggedInUser', JSON.stringify(user));
    // Redirect to assigned work page if provided, otherwise to dashboard
    try {
        const target = (user && user.work_page) ? user.work_page : 'dashboard.html';
        window.location.href = target;
    } catch (e) {
        window.location.href = 'dashboard.html';
    }
}

function logout() {
    localStorage.removeItem('loggedInUser');
    window.location.href = 'index.html';
}

// Exported helpers for other scripts
window.authHelpers = { getLoggedUser, requireAuth, requireAuthAsync, ensureAuthUI, saveUserAndRedirect, logout, guardPage };

// Hide or remove sidebar if current user is not allowed to navigate
function hideSidebarIfNotOwner() {
    try {
        const sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        const user = getLoggedUser();
        const current = window.location.pathname.split('/').pop() || 'index.html';
        // If no user or user's work_page doesn't match current page, hide the sidebar
        if (!user) {
            sidebar.style.display = 'none';
            return;
        }
        // allow management and admin users to keep sidebar visible on dashboard/admin pages
        const isAdmin = (user.department === 'management' || (user.work_page || '') === 'admin.html');
        if (isAdmin) { sidebar.style.display = ''; return; }
        if (user.work_page && user.work_page !== current) {
            sidebar.style.display = 'none';
        } else {
            sidebar.style.display = '';
        }
    } catch (e) {
        // noop
    }
}

window.authHelpers.hideSidebarIfNotOwner = hideSidebarIfNotOwner;

// Restrict sidebar links: keep only the user's assigned page and the logout action
function normalizePageName(p) {
    if (!p) return '';
    try {
        // remove query/hash and directories
        const name = p.split('?')[0].split('#')[0].split('/').pop();
        if (!name) return '';
        return name.endsWith('.html') ? name : name + '.html';
    } catch (e) { return '' }
}

function restrictSidebarLinks() {
    try {
        const user = getLoggedUser();
        // allow management/admin users to see dashboard and admin.html
        const isAdmin = user && (user.department === 'management' || (user.work_page || '') === 'admin.html');
        const allowed = user && user.work_page ? normalizePageName(user.work_page) : '';
        const current = window.location.pathname.split('/').pop() || 'index.html';
        const menu = document.querySelectorAll('.sidebar .sidebar-menu a');
        menu.forEach(a => {
            const href = a.getAttribute('href') || '';
            const page = normalizePageName(href);
            // allow logout button (if it's not a page link) and allow the user's allowed page and the current page
            if (page && (page === allowed || page === current)) {
                a.style.display = '';
                a.removeAttribute('aria-disabled');
            } else if (isAdmin && (page === 'dashboard.html' || page === 'admin.html')) {
                // admins should be able to see dashboard and admin links
                a.style.display = '';
                a.removeAttribute('aria-disabled');
            } else {
                // hide or disable
                a.style.display = 'none';
                a.setAttribute('aria-disabled', 'true');
            }
        });
        // Also hide sidebar header logo area if no links remain visible
        const sidebar = document.querySelector('.sidebar');
        if (sidebar) {
            const anyVisible = Array.from(sidebar.querySelectorAll('.sidebar-menu a')).some(x => x.style.display !== 'none');
            if (!anyVisible) sidebar.style.display = 'none';
        }
    } catch (e) {
        // noop
    }
}

window.authHelpers.restrictSidebarLinks = restrictSidebarLinks;
