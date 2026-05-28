// Storage Key
const STORAGE_KEY = 'boardingHouse_data';

// Pagination and Filtering Globals
let currentPage = 1;
let currentFilter = 'all';

// Initial Default Members
const DEFAULT_MEMBERS = [
    { id: 'm1', name: 'Binula', role: 'Resident', netBalance: 0 },
    { id: 'm2', name: 'Mayura', role: 'Resident', netBalance: 0 },
    { id: 'm3', name: 'Randika', role: 'Resident', netBalance: 0 },
    { id: 'm4', name: 'Naveen', role: 'Guest', netBalance: 0 },
    { id: 'm5', name: 'Laddu', role: 'Guest', netBalance: 0 }
];

function initData() {
    const existingData = localStorage.getItem(STORAGE_KEY);
    if (!existingData) {
        const initialData = {
            members: DEFAULT_MEMBERS,
            transactions: []
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
    }
}

function getData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        let parsed = JSON.parse(data);
        // Force refresh of names and roles to ensure UI matches DEFAULT_MEMBERS even if cached
        parsed.members = parsed.members.map(savedMember => {
            const defaultMember = DEFAULT_MEMBERS.find(m => m.id === savedMember.id);
            return defaultMember ? { ...savedMember, name: defaultMember.name, role: defaultMember.role } : savedMember;
        });
        return parsed;
    }
    return { members: DEFAULT_MEMBERS, transactions: [] };
}

function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// --- CORE RECALCULATION LOGIC ---
function recalculateBalances() {
    const data = getData();

    // 1. Reset all balances to zero
    data.members.forEach(member => {
        member.netBalance = 0;
    });

    // 2. Re-apply math from ledger chronologically
    data.transactions.forEach(txn => {
        const splitAmount = txn.totalAmount / txn.beneficiaries.length;

        txn.beneficiaries.forEach(beneficiaryId => {
            const member = data.members.find(m => m.id === beneficiaryId);
            if (member) member.netBalance -= splitAmount;
        });

        txn.payers.forEach(payer => {
            const member = data.members.find(m => m.id === payer.memberId);
            if (member) member.netBalance += payer.netContribution;
        });
    });

    saveData(data);
}

// Format currency as Rs.
function formatCurrency(amount) {
    const formattedAmount = Math.abs(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (amount < 0 ? '- ' : '') + 'Rs. ' + formattedAmount;
}

// Render UI Components
function renderUI() {
    const data = getData();

    // 1. Render Dashboard Members
    const memberList = document.getElementById('member-list');
    if (memberList) {
        memberList.innerHTML = '';
        data.members.forEach(member => {
            const card = document.createElement('div');
            card.className = 'member-card neo-box';

            let balanceClass = 'balance-zero';
            let balanceText = formatCurrency(member.netBalance);

            if (member.netBalance > 0) {
                balanceClass = 'balance-positive';
                balanceText = '+ ' + balanceText;
            } else if (member.netBalance < 0) {
                balanceClass = 'balance-negative';
            }

            card.innerHTML = `
                <div class="member-info">
                    <span class="member-name">${member.name}</span>
                    <span class="member-role">${member.role}</span>
                </div>
                <div class="member-balance ${balanceClass}">
                    ${balanceText}
                </div>
            `;
            memberList.appendChild(card);
        });
    }

    // 2. Render Ledger / Transactions
    const transactionList = document.getElementById('transaction-list');
    const paginationControls = document.getElementById('pagination-controls');
    if (transactionList) {
        transactionList.innerHTML = '';
        if (paginationControls) paginationControls.innerHTML = '';

        // Sort transactions by date descending, then by id descending
        let sortedTxns = [...data.transactions].sort((a, b) => {
            const dateDiff = new Date(b.date) - new Date(a.date);
            if (dateDiff !== 0) return dateDiff;
            return b.id.localeCompare(a.id);
        });

        // Apply Date Filter
        if (currentFilter !== 'all') {
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            sortedTxns = sortedTxns.filter(txn => {
                const txnDate = new Date(txn.date);
                txnDate.setHours(0, 0, 0, 0);
                const diffTime = Math.abs(now - txnDate);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                if (currentFilter === 'today') return diffDays === 0;
                if (currentFilter === '7days') return diffDays <= 7;
                if (currentFilter === '30days') return diffDays <= 30;
                return true;
            });
        }

        if (sortedTxns.length === 0) {
            transactionList.innerHTML = '<div class="empty-state neo-box">No recent transactions.</div>';
        } else {
            // Apply Pagination
            const itemsPerPage = 10;
            const totalPages = Math.ceil(sortedTxns.length / itemsPerPage);

            if (currentPage > totalPages) currentPage = totalPages;
            if (currentPage < 1) currentPage = 1;

            const startIndex = (currentPage - 1) * itemsPerPage;
            const paginatedTxns = sortedTxns.slice(startIndex, startIndex + itemsPerPage);

            paginatedTxns.forEach(txn => {
                const card = document.createElement('div');
                card.className = 'transaction-card neo-box';

                const dateStr = new Date(txn.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

                // Build string representations for the details pane
                const payerNames = txn.payers.map(p => {
                    const m = data.members.find(member => member.id === p.memberId);
                    return m ? `${m.name} (${formatCurrency(p.netContribution)})` : 'Unknown';
                }).join(', ');

                const benNames = txn.beneficiaries.map(bId => {
                    const m = data.members.find(member => member.id === bId);
                    return m ? m.name : 'Unknown';
                }).join(', ');

                card.innerHTML = `
                    <div class="transaction-header">
                        <div class="transaction-details">
                            <span class="transaction-desc">${txn.description}</span>
                            <span class="transaction-date">${dateStr}</span>
                        </div>
                        <div class="transaction-amount">
                            ${formatCurrency(txn.totalAmount)}
                        </div>
                    </div>
                    <div class="transaction-details-pane">
                        <div class="pane-info"><strong>Paid by:</strong> ${payerNames}</div>
                        <div class="pane-info"><strong>Shared by:</strong> ${benNames}</div>
                        <div class="pane-actions">
                            <button class="btn btn-sm btn-edit" data-id="${txn.id}">Edit</button>
                            <button class="btn btn-danger btn-sm btn-delete" data-id="${txn.id}">Delete</button>
                        </div>
                    </div>
                `;

                // Toggle details pane
                const header = card.querySelector('.transaction-header');
                header.addEventListener('click', () => {
                    card.classList.toggle('expanded');
                });

                // Edit and Delete buttons logic
                const editBtn = card.querySelector('.btn-edit');
                const deleteBtn = card.querySelector('.btn-delete');

                editBtn.addEventListener('click', (e) => {
                    e.stopPropagation(); // prevent toggling the pane
                    openEditModal(txn);
                });

                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (confirm(`Are you sure you want to delete "${txn.description}"?`)) {
                        deleteTransaction(txn.id);
                    }
                });

                transactionList.appendChild(card);
            });

            // Render Pagination buttons
            if (paginationControls && totalPages > 1) {
                for (let i = 1; i <= totalPages; i++) {
                    const btn = document.createElement('button');
                    btn.className = `page-btn ${i === currentPage ? 'active' : ''}`;
                    btn.textContent = i;
                    btn.addEventListener('click', () => {
                        currentPage = i;
                        renderUI();
                    });
                    paginationControls.appendChild(btn);
                }
            }
        }
    }
}

function deleteTransaction(id) {
    const data = getData();
    data.transactions = data.transactions.filter(t => t.id !== id);
    saveData(data);
    recalculateBalances();
    renderUI();
}

function openEditModal(txn) {
    const modal = document.getElementById('expense-modal');
    document.getElementById('edit-txn-id').value = txn.id;

    // Populate form
    document.getElementById('exp-desc').value = txn.description;
    document.getElementById('exp-amount').value = txn.totalAmount;

    // The date input expects format YYYY-MM-DD
    const dateInput = document.getElementById('exp-date');
    if (txn.date) {
        dateInput.value = new Date(txn.date).toISOString().split('T')[0];
    }

    // Populate member rows
    document.querySelectorAll('.member-form-row').forEach(row => {
        const checkbox = row.querySelector('.beneficiary-checkbox');
        const numInput = row.querySelector('.payer-input');
        const memberId = checkbox.value;

        checkbox.checked = txn.beneficiaries.includes(memberId);

        const payerMatch = txn.payers.find(p => p.memberId === memberId);
        if (payerMatch) {
            numInput.value = payerMatch.netContribution;
        } else {
            numInput.value = '';
        }
    });

    modal.classList.add('active');
    document.body.classList.add('no-scroll');
}

// Export function
function exportBackup() {
    const dataStr = localStorage.getItem(STORAGE_KEY) || JSON.stringify(getData());
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-');
    const exportFileDefaultName = `boarding_house_backup_${timestamp}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    document.body.appendChild(linkElement);
    linkElement.click();
    document.body.removeChild(linkElement);
}

// Import function
function importBackup(file) {
    if (!file) return;

    if (!confirm('WARNING: This will permanently overwrite all current active data. Are you absolutely sure you want to proceed?')) {
        return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const importedData = JSON.parse(e.target.result);

            if (importedData && Array.isArray(importedData.members) && Array.isArray(importedData.transactions)) {
                saveData(importedData);
                alert("Backup successfully imported!");
                recalculateBalances(); // Safety recalculation on import
                renderUI();
            } else {
                throw new Error("Invalid backup structure.");
            }
        } catch (error) {
            console.error("Error parsing backup file:", error);
            alert("Failed to import backup: Invalid JSON or incorrect format.");
        }
    };
    reader.readAsText(file);
}

// Setup Form and Logic
function setupForm() {
    const data = getData();
    const membersContainer = document.getElementById('members-container');

    if (membersContainer) {
        membersContainer.innerHTML = '';

        data.members.forEach(member => {
            const row = document.createElement('label');
            row.className = 'member-form-row';
            row.innerHTML = `
                <input type="checkbox" class="beneficiary-checkbox" value="${member.id}" checked>
                <span class="member-form-name">${member.name}</span>
                <input type="number" class="payer-input" data-id="${member.id}" min="0" step="1" placeholder="0">
            `;
            membersContainer.appendChild(row);
        });

        // Prevent decimal keystrokes on all number inputs
        const numInputs = document.querySelectorAll('input[type="number"]');
        numInputs.forEach(input => {
            input.addEventListener('keydown', (e) => {
                if (e.key === '.' || e.key === ',') {
                    e.preventDefault();
                }
            });
        });
    }

    const dateInput = document.getElementById('exp-date');
    if (dateInput) {
        // Set default date to today
        dateInput.valueAsDate = new Date();
    }

    const form = document.getElementById('expense-form');
    if (form) {
        form.removeEventListener('submit', handleExpenseSubmit);
        form.addEventListener('submit', handleExpenseSubmit);
    }
}

function handleExpenseSubmit(e) {
    e.preventDefault();

    const desc = document.getElementById('exp-desc').value.trim();
    const totalAmount = parseFloat(document.getElementById('exp-amount').value);
    const editId = document.getElementById('edit-txn-id').value;

    if (!desc || isNaN(totalAmount) || totalAmount <= 0) {
        alert("Please enter a valid description and total amount.");
        return;
    }

    const dateInput = document.getElementById('exp-date').value;
    const expenseDate = dateInput ? new Date(dateInput).toISOString() : new Date().toISOString();

    // Gather payers from the consolidated list
    const payerInputs = document.querySelectorAll('.payer-input');
    let sumContributions = 0;
    const payers = [];

    payerInputs.forEach(input => {
        const val = parseFloat(input.value);
        if (!isNaN(val) && val > 0) {
            sumContributions += val;
            payers.push({ memberId: input.dataset.id, netContribution: val });
        }
    });

    if (Math.abs(sumContributions - totalAmount) > 0.001) {
        alert(`Error: Contributions sum (${formatCurrency(sumContributions)}) must equal Total Amount (${formatCurrency(totalAmount)}).`);
        return;
    }

    // Gather beneficiaries from the same consolidated list
    const checkedBens = document.querySelectorAll('.beneficiary-checkbox:checked');
    const beneficiaries = Array.from(checkedBens).map(cb => cb.value);

    if (beneficiaries.length === 0) {
        alert("Please select at least one beneficiary who shares the cost.");
        return;
    }

    const data = getData();

    const transactionData = {
        id: editId ? editId : 'txn_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        date: expenseDate,
        description: desc,
        totalAmount: totalAmount,
        payers: payers,
        beneficiaries: beneficiaries
    };

    if (editId) {
        // Update existing
        const index = data.transactions.findIndex(t => t.id === editId);
        if (index !== -1) {
            data.transactions[index] = transactionData;
        }
    } else {
        // Create new
        data.transactions.push(transactionData);
    }

    saveData(data);

    // Automatically recalculate all balances from scratch
    recalculateBalances();

    // Refresh UI and close modal
    renderUI();
    document.getElementById('expense-modal').classList.remove('active');
    document.body.classList.remove('no-scroll');
    e.target.reset();

    // Reset inputs specifically to clear Draft Conflicts completely
    document.getElementById('edit-txn-id').value = '';
    document.getElementById('exp-date').valueAsDate = new Date();
}

// Modal Setup
function setupModal() {
    const modal = document.getElementById('expense-modal');
    const fab = document.getElementById('fab-add-expense');
    const closeBtn = document.getElementById('modal-close');

    if (fab && modal && closeBtn) {
        fab.addEventListener('click', () => {
            // Explicitly clear everything to prevent Draft Conflicts
            const form = document.getElementById('expense-form');
            if (form) form.reset();

            document.getElementById('edit-txn-id').value = '';
            document.getElementById('exp-date').valueAsDate = new Date();

            // Set default checked states and empty number values
            document.querySelectorAll('.member-form-row').forEach(row => {
                row.querySelector('.beneficiary-checkbox').checked = true;
                row.querySelector('.payer-input').value = '';
            });

            modal.classList.add('active');
            document.body.classList.add('no-scroll');
        });

        closeBtn.addEventListener('click', () => {
            modal.classList.remove('active');
            document.body.classList.remove('no-scroll');
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
                document.body.classList.remove('no-scroll');
            }
        });
    }
}

// Initialize on DOM load
document.addEventListener('DOMContentLoaded', () => {
    initData();
    renderUI();
    setupForm();
    setupModal();

    const exportBtn = document.getElementById('btn-export');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportBackup);
    }

    const filterSelect = document.getElementById('txn-filter');
    if (filterSelect) {
        filterSelect.addEventListener('change', (e) => {
            currentFilter = e.target.value;
            currentPage = 1;
            renderUI();
        });
    }

    const importTriggerBtn = document.getElementById('btn-import-trigger');
    const importInput = document.getElementById('import-backup');

    if (importTriggerBtn && importInput) {
        importTriggerBtn.addEventListener('click', () => importInput.click());

        importInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            importBackup(file);
            e.target.value = '';
        });
    }

    const resetBtn = document.getElementById('btn-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('WARNING: This will completely wipe all data and reset the app to default. This action cannot be undone. Are you sure you want to Factory Reset?')) {
                localStorage.removeItem(STORAGE_KEY);
                window.location.reload();
            }
        });
    }
});
