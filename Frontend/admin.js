document.addEventListener('DOMContentLoaded', function () {
    var api = window.location.port === '5500' ? window.location.protocol + '//' + window.location.hostname + '/Fitness/backend/api.php' : '../backend/api.php';
    var login = document.getElementById('admin-login');
    var dashboard = document.getElementById('admin-dashboard');
    var adminPassword = document.getElementById('admin-password');
    var adminPasswordToggle = document.getElementById('admin-password-toggle');
    var modal = document.getElementById('admin-modal');
    var managementSidebar = document.querySelector('.admin-management-sidebar');
    var adminPanelToggle = document.getElementById('admin-panel-toggle');
    var adminSidebarPin = document.getElementById('admin-sidebar-pin');
    var modalForm = document.getElementById('entity-form');
    var modalFields = document.getElementById('modal-fields');
    var currentEntity = '';
    var editingId = null;
    var fields = {
        members: [['name', 'Member Name'], ['email', 'Email', 'email'], ['phone', 'Phone'], ['plan', 'Plan'], ['status', 'Membership Status', 'select', ['Active', 'Expired', 'Pending']], ['joined', 'Joined Date', 'date']],
        plans: [['name', 'Plan Name'], ['price', 'Price'], ['duration', 'Duration'], ['description', 'Description', 'textarea']],
        trainers: [['name', 'Trainer Name'], ['photo', 'Profile Photo URL'], ['specialization', 'Specialization'], ['experience', 'Experience'], ['contact', 'Contact Details']],
        services: [['name', 'Service Name'], ['description', 'Description', 'textarea'], ['status', 'Status', 'select', ['Active', 'Inactive']]],
        facilities: [['name', 'Facility Name'], ['image', 'Facility Image URL'], ['description', 'Description', 'textarea']],
        payments: [['member', 'Member Name'], ['plan', 'Plan'], ['amount', 'Amount'], ['status', 'Payment Status', 'select', ['Pending Verification', 'Paid', 'Rejected']], ['date', 'Payment Date', 'date']]
    };
    var labels = { members: 'Member', plans: 'Plan', trainers: 'Trainer', services: 'Service', facilities: 'Facility', payments: 'Payment' };
    var cache = {};
    var reportDate = new Date();
    document.getElementById('payment-report-year').value = reportDate.getFullYear();
    document.getElementById('payment-report-month').value = reportDate.getMonth() + 1;

    adminPasswordToggle.addEventListener('click', function () {
        var showPassword = adminPassword.type === 'password';
        adminPassword.type = showPassword ? 'text' : 'password';
        adminPasswordToggle.setAttribute('aria-pressed', String(showPassword));
        adminPasswordToggle.setAttribute('aria-label', showPassword ? 'Hide password' : 'Show password');
        adminPasswordToggle.querySelector('i').className = showPassword ? 'bi bi-eye-slash' : 'bi bi-eye';
    });

    if (adminPanelToggle && managementSidebar) {
        adminPanelToggle.addEventListener('click', function (event) {
            event.preventDefault();
            var opening = !managementSidebar.classList.contains('is-open');
            managementSidebar.classList.toggle('is-open', opening);
            if (opening) managementSidebar.classList.remove('is-collapsed');
            adminPanelToggle.classList.toggle('is-active', opening);
        });
    }

    if (adminSidebarPin && managementSidebar) {
        adminSidebarPin.addEventListener('click', function () {
            managementSidebar.classList.toggle('is-collapsed');
            adminSidebarPin.title = managementSidebar.classList.contains('is-collapsed') ? 'Expand management menu' : 'Collapse management menu';
        });
    }

    function request(action, options, query) {
        options = options || {};
        options.headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
        options.credentials = 'include';
        return fetch(api + '?action=' + encodeURIComponent(action) + (query || ''), options).then(function (response) {
            return response.text().then(function (text) {
                var data;
                try { data = JSON.parse(text); } catch (error) { throw new Error('PHP API unavailable. Open the website through http://localhost/Fitness.'); }
                if (!response.ok || !data.success) throw new Error(data.message || 'Request failed.');
                return data;
            });
        });
    }
    function escapeHTML(value) { return String(value || '').replace(/[&<>'"]/g, function (character) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]; }); }
    function renderValue(key, value) {
        var safeValue = escapeHTML(value);
        if ((key === 'image' || key === 'photo') && value) return '<img class="admin-table-image" src="' + safeValue + '" alt="' + key + ' preview" loading="lazy" onerror="this.classList.add(\'is-broken\')"><span class="admin-image-url">' + safeValue + '</span>';
        if (key === 'description') return '<span class="admin-details">' + (safeValue || 'No details added.') + '</span>';
        return safeValue || '<span class="admin-muted">—</span>';
    }
    function showNotice(message) { var note = document.getElementById('admin-note'); note.textContent = message; window.setTimeout(function () { note.textContent = ''; }, 3000); }
    function loadEntity(entity) { return request(entity).then(function (result) { cache[entity] = result.data; return result.data; }); }
    function formatCurrency(amount) { return '₹' + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 }); }
    function renderPaymentTable() {
        request('payments').then(function (result) {
            var target = document.getElementById('payments-table');
            target.innerHTML = result.data.length ? '<table><thead><tr><th>Member</th><th>Age / Gender</th><th>Plan</th><th>Amount</th><th>Payment</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody>' + result.data.map(function (item) {
                var member = '<strong>' + escapeHTML(item.member) + '</strong><small>' + escapeHTML(item.email) + '</small><small>' + escapeHTML(item.phone) + '</small>';
                if (item.address) member += '<small>Address: ' + escapeHTML(item.address) + '</small>';
                if (item.emergency_name || item.emergency_phone) member += '<small>Emergency: ' + escapeHTML(item.emergency_name) + ' ' + escapeHTML(item.emergency_phone) + '</small>';
                var payment = '<strong>' + escapeHTML(item.payment_method || 'Manual entry') + '</strong>' + (item.reference ? '<small>Ref: ' + escapeHTML(item.reference) + '</small>' : '');
                var serviceFee = Number(item.service_fee || 0);
                var amount = '<strong>' + formatCurrency(item.amount) + '</strong>';
                if (serviceFee > 0) amount += '<small>Plan: ' + formatCurrency(Number(item.amount) - serviceFee) + '</small><small>Cash handling fee: ' + formatCurrency(serviceFee) + '</small>';
                var actions = item.status === 'Pending Verification'
                    ? '<button class="table-action" data-action="payment-status" data-status="Paid" data-id="' + escapeHTML(item.id) + '">Mark paid</button><button class="table-action table-delete" data-action="payment-status" data-status="Rejected" data-id="' + escapeHTML(item.id) + '">Reject</button>'
                    : '<span class="admin-muted">—</span>';
                return '<tr><td>' + member + '</td><td>' + escapeHTML(item.age) + ' / ' + escapeHTML(item.gender) + '</td><td>' + escapeHTML(item.plan) + '</td><td>' + amount + '</td><td>' + payment + '</td><td>' + escapeHTML(item.status) + '</td><td>' + escapeHTML(item.date) + '</td><td class="table-actions">' + actions + '</td></tr>';
            }).join('') + '</tbody></table>' : '<p class="admin-empty">No payment records yet.</p>';
        }).catch(function (error) { showNotice(error.message); });
    }
    function renderPaymentReports() {
        var yearInput = document.getElementById('payment-report-year');
        var monthInput = document.getElementById('payment-report-month');
        var year = Number(yearInput.value) || new Date().getFullYear();
        var month = Number(monthInput.value) || new Date().getMonth() + 1;
        request('payment_reports', {}, '&year=' + encodeURIComponent(year) + '&month=' + encodeURIComponent(month)).then(function (report) {
            var monthly = report.monthly;
            var yearly = report.yearly;
            document.getElementById('monthly-paid-amount').textContent = formatCurrency(monthly.paid_amount);
            document.getElementById('monthly-paid-count').textContent = monthly.paid_count;
            document.getElementById('monthly-pending-count').textContent = monthly.pending_count;
            document.getElementById('yearly-paid-amount').textContent = formatCurrency(yearly.paid_amount);
            document.getElementById('yearly-paid-count').textContent = yearly.paid_count;
            document.getElementById('yearly-pending-count').textContent = yearly.pending_count;
            document.getElementById('year-report-title').textContent = 'Monthly breakdown — ' + report.year;

            var monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            var monthlyData = {};
            report.months.forEach(function (item) { monthlyData[Number(item.month)] = item; });
            document.getElementById('year-payment-report').innerHTML = monthNames.map(function (name, index) {
                var item = monthlyData[index + 1] || {};
                return '<tr><td>' + name + '</td><td>' + Number(item.paid_count || 0) + '</td><td>' + formatCurrency(item.paid_amount) + '</td><td>' + Number(item.pending_count || 0) + '</td></tr>';
            }).join('');
        }).catch(function (error) { showNotice(error.message); });
    }
    function renderTable(entity) {
        if (entity === 'payments') {
            renderPaymentTable();
            return;
        }
        loadEntity(entity).then(function (data) {
            var target = document.getElementById(entity + '-table');
            if (entity === 'enquiries') {
                target.innerHTML = data.length ? '<table><thead><tr><th>Name</th><th>Contact</th><th>Rating</th><th>Feedback / Message</th><th>Received</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + data.map(function (item) { return '<tr class="' + (item.read ? '' : 'row-unread') + '"><td><strong>' + escapeHTML(item.name) + '</strong></td><td>' + escapeHTML(item.email) + '<small>' + escapeHTML(item.phone || 'No phone provided') + '</small></td><td>' + (item.rating ? escapeHTML(item.rating) + ' / 5' : '—') + '</td><td class="table-details-cell">' + escapeHTML(item.message) + '</td><td>' + escapeHTML(item.created_at || '') + '</td><td>' + (item.read ? 'Read' : 'New') + '</td><td><button class="table-action" data-action="read" data-id="' + item.id + '">' + (item.read ? 'Unread' : 'Read') + '</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="admin-empty">No feedback or enquiries yet.</p>';
                return;
            }
            var columns = Object.keys(data[0] || {}).filter(function (key) { return key !== 'id' && key !== 'created_at' && key !== 'updated_at' && key !== 'password_hash'; });
            target.innerHTML = data.length ? '<table><thead><tr>' + columns.map(function (key) { return '<th>' + key.replace(/_/g, ' ').replace(/^[a-z]/, function (letter) { return letter.toUpperCase(); }) + '</th>'; }).join('') + '<th>Actions</th></tr></thead><tbody>' + data.map(function (item) { return '<tr>' + columns.map(function (key) { return '<td class="' + ((key === 'description') ? 'table-details-cell' : '') + '">' + renderValue(key, item[key]) + '</td>'; }).join('') + '<td class="table-actions"><button class="table-action" title="Edit record" aria-label="Edit record" data-action="edit" data-entity="' + entity + '" data-id="' + item.id + '"><i class="bi bi-pencil-square"></i><span>Edit</span></button><button class="table-action table-delete" title="Delete record" aria-label="Delete record" data-action="delete" data-entity="' + entity + '" data-id="' + item.id + '"><i class="bi bi-trash3"></i><span>Delete</span></button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="admin-empty">No records yet. Add the first one.</p>';
        }).catch(function (error) { showNotice(error.message); });
    }
    function renderDashboard() {
        request('admin_dashboard').then(function (result) {
            var stats = result.stats;
            document.querySelector('[data-stat="members"]').textContent = stats.users || 0;
            document.querySelector('[data-stat="active"]').textContent = stats.active || 0;
            document.querySelector('[data-stat="expired"]').textContent = stats.expired || 0;
            document.querySelector('[data-stat="trainers"]').textContent = stats.trainers || 0;
            document.querySelector('[data-stat="enquiries"]').textContent = stats.newEnquiries || 0;
            document.querySelector('[data-stat="recent"]').textContent = (result.recent || []).length;
            document.getElementById('recent-members').innerHTML = (result.recent || []).map(function (item) { return '<div class="recent-member"><span><strong>' + escapeHTML(item.name) + '</strong><small>' + escapeHTML(item.email) + '</small></span></div>'; }).join('') || '<p class="admin-empty">No members yet.</p>';
        }).catch(function (error) { showNotice(error.message); });
    }
    function showSection(section) {
        document.querySelectorAll('.admin-nav-item').forEach(function (item) { item.classList.toggle('is-active', item.dataset.section === section); });
        document.querySelectorAll('.admin-view').forEach(function (view) { view.classList.toggle('is-visible', view.dataset.view === section); });
        document.getElementById('section-title').textContent = section === 'dashboard' ? 'Dashboard' : document.querySelector('[data-section="' + section + '"]').textContent;
        if (section === 'dashboard') renderDashboard();
        else if (section === 'reports') renderPaymentReports();
        else renderTable(section);
    }
    function openModal(entity, id) {
        currentEntity = entity; editingId = id || null;
        var item = id && cache[entity] ? cache[entity].find(function (record) { return record.id === id; }) : {};
        document.getElementById('modal-title').textContent = (id ? 'Edit ' : 'Add ') + labels[entity];
        modalFields.innerHTML = fields[entity].map(function (field) { var type = field[2] || 'text'; var value = escapeHTML(item[field[0]] || ''); if (type === 'select') return '<label>' + field[1] + '<select name="' + field[0] + '">' + field[3].map(function (option) { return '<option ' + (option === item[field[0]] ? 'selected' : '') + '>' + option + '</option>'; }).join('') + '</select></label>'; if (type === 'textarea') return '<label>' + field[1] + '<textarea name="' + field[0] + '" required>' + value + '</textarea></label>'; return '<label>' + field[1] + '<input type="' + type + '" name="' + field[0] + '" value="' + value + '" required></label>'; }).join('');
        modal.showModal();
    }

    document.querySelectorAll('.admin-nav-item').forEach(function (button) { button.addEventListener('click', function () { showSection(button.dataset.section); }); });
    document.querySelectorAll('[data-go]').forEach(function (button) { button.addEventListener('click', function () { showSection(button.dataset.go); if (button.dataset.add) openModal(button.dataset.add); }); });
    document.querySelectorAll('.admin-add').forEach(function (button) { button.addEventListener('click', function () { openModal(button.dataset.entity); }); });
    document.getElementById('refresh-payment-reports').addEventListener('click', renderPaymentReports);
    document.addEventListener('click', function (event) {
        var action = event.target.closest('[data-action]'); if (!action) return;
        if (action.dataset.action === 'payment-status') {
            request('payment_status', { method: 'POST', body: JSON.stringify({ id: action.dataset.id, status: action.dataset.status }) })
                .then(function () { renderPaymentTable(); renderPaymentReports(); renderDashboard(); showNotice('Payment status updated.'); })
                .catch(function (error) { showNotice(error.message); });
            return;
        }
        if (action.dataset.action === 'edit') openModal(action.dataset.entity, action.dataset.id);
        if (action.dataset.action === 'delete' && window.confirm('Delete this record?')) fetch(api + '?action=delete&entity=' + encodeURIComponent(action.dataset.entity) + '&id=' + encodeURIComponent(action.dataset.id), { method: 'DELETE', credentials: 'include' }).then(function (response) { return response.text().then(function (text) { var data; try { data = JSON.parse(text); } catch (parseError) { throw new Error('PHP API unavailable. Open the website through http://localhost/Fitness.'); } if (!response.ok || !data.success) throw new Error(data.message || 'Delete failed.'); return data; }); }).then(function () { renderTable(action.dataset.entity); renderDashboard(); showNotice('Record deleted.'); }).catch(function (error) { showNotice(error.message); });
        if (action.dataset.action === 'read') request('toggle_enquiry', { method: 'POST', body: JSON.stringify({ id: action.dataset.id }) }).then(function () { renderTable('enquiries'); renderDashboard(); });
    });
    modalForm.addEventListener('submit', function (event) {
        if (!event.submitter || event.submitter.value !== 'save') return;
        event.preventDefault();
        var data = Object.fromEntries(new FormData(modalForm));
        request('save', { method: 'POST', body: JSON.stringify({ entity: currentEntity, id: editingId, data: data }) }).then(function () { modal.close(); renderTable(currentEntity); renderDashboard(); showNotice(labels[currentEntity] + ' saved successfully.'); }).catch(function (error) { showNotice(error.message); });
    });
    document.getElementById('admin-logout').addEventListener('click', function () { request('logout', { method: 'POST' }).then(function () { window.location.href = 'admin.html'; }); });
    document.getElementById('admin-login-form').addEventListener('submit', function (event) { event.preventDefault(); request('admin_login', { method: 'POST', body: JSON.stringify({ email: document.getElementById('admin-email').value.trim(), password: document.getElementById('admin-password').value }) }).then(function () { login.hidden = true; dashboard.hidden = false; renderDashboard(); }).catch(function (error) { document.getElementById('admin-login-error').textContent = error.message; }); });
    request('session').then(function (session) { if (session.adminLoggedIn) { login.hidden = true; dashboard.hidden = false; renderDashboard(); } });
});
