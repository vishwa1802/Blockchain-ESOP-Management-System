// Real blockchain and database integration
let web3Manager = null;
let database = null;
let integrityManager = null;
let currentUser = null;
let currentRole = 'employee';
let currentCompany = null;

// Initialize the application
async function initializeApp() {
    try {
        // Initialize Web3 Manager
        web3Manager = new Web3ESOPManager();
        await web3Manager.initialize();
        
        // Initialize Database
        database = new ESOPDatabase();
        await database.initializeFirestore();
        
        // Initialize Data Integrity Manager
        integrityManager = new DataIntegrityManager(web3Manager, database);
        await integrityManager.initialize();

        
        console.log('ESOP Management System initialized successfully');
    } catch (error) {
        console.error('Failed to initialize application:', error);
        showAlert('Failed to initialize application. Please refresh the page.', 'error', 'alertContainer');
    }
}


// Generate random hash
function generateHash(prefix = '0x') {
    const chars = '0123456789abcdef';
    let hash = prefix;
    for (let i = 0; i < 64; i++) {
        hash += chars[Math.floor(Math.random() * chars.length)];
    }
    return hash;
}

// Generate contract address
function generateContractAddress() {
    return generateHash('0x').substring(0, 42);
}

// Company registration and management
async function registerCompany(companyData) {
    try {
        const result = await web3Manager.registerCompany(companyData);
        return result;
    } catch (error) {
        console.error('Failed to register company:', error);
        throw error;
    }
}

// Employee management
async function addEmployeeToCompany(companyId, employeeData) {
    try {
        const result = await web3Manager.addEmployee(companyId, employeeData);
        return result;
    } catch (error) {
        console.error('Failed to add employee:', error);
        throw error;
    }
}

// Get company data
async function getCompany(companyId) {
    try {
        return await database.getCompany(companyId);
    } catch (error) {
        console.error('Failed to get company:', error);
        throw error;
    }
}

// Get employee data
async function getEmployee(employeeId) {
    try {
        return await database.getEmployee(employeeId);
    } catch (error) {
        console.error('Failed to get employee:', error);
        throw error;
    }
}

// Show/Hide Screens
function showScreen(screenId) {
    document.querySelectorAll('.auth-container, .container').forEach(el => el.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
}

// Role Selection
document.querySelectorAll('.role-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
        this.classList.add('active');
        currentRole = this.dataset.role;
        // Toggle Register link
        const regWrapper = document.getElementById('registerLinkWrapper');
        if (regWrapper) {
            if (currentRole === 'admin') {
                regWrapper.innerHTML = `Don't have an account? <a href="#" id="showRegister">Register Company</a>`;
            } else {
                regWrapper.innerHTML = `New employee? <a href="#" id="showRegister">Register</a>`;
            }
        }
        // Hide password row (wallet-based auth)
        const pwdRow = document.getElementById('passwordRow');
        if (pwdRow) pwdRow.style.display = 'none';
        // Show companyId only for employee
        const companyRow = document.getElementById('companyIdRow');
        if (companyRow) companyRow.style.display = currentRole === 'employee' ? 'block' : 'none';

        // Re-bind showRegister click for current role
        bindRegisterLink();
    });
});

// Show Alert
function showAlert(message, type, containerId) {
    const container = document.getElementById(containerId);
    container.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
    setTimeout(() => container.innerHTML = '', 3000);
}

// Login with blockchain wallet
document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    try {
        if (!web3Manager.isConnected) {
            await web3Manager.requestAccountAccess();
        }

        const email = document.getElementById('loginEmail').value;

        if (currentRole === 'admin') {
            // Check if wallet is registered as company in Firestore
            let company = await database.getCompanyByWallet(web3Manager.account);
            
            // If missing in Firestore but on-chain company exists, auto-sync it
            if (!company) {
                try {
                    const isRegistered = await web3Manager.contracts.factory.methods.isCompanyRegistered(web3Manager.account).call();
                    if (isRegistered) {
                        const info = await web3Manager.contracts.factory.methods.getCompanyInfo(web3Manager.account).call();
                        const tokenAddress = info.tokenContract;
                        let totalShares = 0; let tokenSymbol = 'ESOP'; let tokenName = 'ESOP Token'; let decimals = 18;
                        try {
                            if (window.ESOPTokenABI && tokenAddress && tokenAddress !== '0x0000000000000000000000000000000000000000') {
                                const token = new web3Manager.web3.eth.Contract(window.ESOPTokenABI, tokenAddress);
                                const [sym, name, dec, total] = await Promise.all([
                                    token.methods.symbol().call().catch(() => 'ESOP'),
                                    token.methods.name().call().catch(() => 'ESOP Token'),
                                    token.methods.decimals().call().catch(() => 18),
                                    token.methods.totalCompanyShares().call().catch(() => 0)
                                ]);
                                tokenSymbol = sym || tokenSymbol;
                                tokenName = name || tokenName;
                                decimals = Number(dec) || 18;
                                totalShares = Number(total) || 0;
                            }
                        } catch (_) {}
                        // Create the missing Firestore document
                        company = await database.createCompany({
                            name: info.name || 'Company',
                            email: email,
                            walletAddress: web3Manager.account,
                            totalShares,
                            tokenSymbol,
                            tokenName,
                            contractAddress: tokenAddress,
                            blockchainHash: null
                        });
                    }
                } catch (_) { /* ignore and fall through */ }
            }

            const sameEmail = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
            if (company && sameEmail(company.email, email)) {
                currentUser = { ...company, role: 'admin' };
                currentCompany = company;
                showScreen('adminDashboard');
                await loadAdminDashboard();
                
                await database.logTransaction({
                    hash: `login_${Date.now()}`,
                    type: 'admin_login',
                    from: web3Manager.account,
                    to: null,
                    amount: 0,
                    companyId: company.id,
                    employeeId: null,
                    blockNumber: await web3Manager.web3.eth.getBlockNumber(),
                    gasUsed: 0,
                    gasPrice: 0,
                    status: 'confirmed',
                    description: 'Admin login'
                });
            } else {
                showAlert('Wallet not registered as company admin', 'error', 'alertContainer');
            }
        } else {
            // Check if wallet is registered as employee
            const employee = await database.getEmployeeByWallet(web3Manager.account);
            
            if (employee && employee.email === email) {
                currentUser = { ...employee, role: 'employee' };
                currentCompany = await database.getCompany(employee.companyId);
                showScreen('employeeDashboard');
                await loadEmployeeDashboard();
                
                await database.logTransaction({
                    hash: `login_${Date.now()}`,
                    type: 'employee_login',
                    from: web3Manager.account,
                    to: null,
                    amount: 0,
                    companyId: employee.companyId,
                    employeeId: employee.id,
                    blockNumber: await web3Manager.web3.eth.getBlockNumber(),
                    gasUsed: 0,
                    gasPrice: 0,
                    status: 'confirmed',
                    description: 'Employee login'
                });
            } else {
                showAlert('Wallet not registered as employee', 'error', 'alertContainer');
            }
        }
    } catch (error) {
        console.error('Login failed:', error);
        showAlert('Login failed: ' + error.message, 'error', 'alertContainer');
    }
});

// Register Company
document.getElementById('registerForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    try {
        if (!web3Manager.isConnected) {
            await web3Manager.requestAccountAccess();
        }

        const companyData = {
            name: document.getElementById('regName').value,
            email: document.getElementById('regEmail').value,
            walletAddress: web3Manager.account,
            totalShares: parseInt(document.getElementById('regTotalShares').value) || 1000000,
            tokenSymbol: document.getElementById('regTokenSymbol').value || 'ESOP',
            tokenName: document.getElementById('regTokenName').value || 'ESOP Token',
            // Required by ESOPFactory.registerCompany(..., decimals)
            decimals: 18
        };

        // Check if company already exists
        const existingCompany = await database.getCompanyByWallet(web3Manager.account);
        if (existingCompany) {
            showAlert('Company already registered with this wallet', 'error', 'registerAlertContainer');
            return;
        }

        // Register company on blockchain and database
        const result = await registerCompany(companyData);
        
        showAlert('Company registration successful! Smart contract deployed on blockchain.', 'success', 'registerAlertContainer');
        
        setTimeout(() => {
            document.getElementById('registerForm').reset();
            showScreen('loginScreen');
        }, 3000);
        
    } catch (error) {
        console.error('Company registration failed:', error);
        showAlert('Registration failed: ' + error.message, 'error', 'registerAlertContainer');
    }
});

// Log transaction
function logTransaction(type, from, to, amount, description) {
    const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
    const transaction = {
        hash: generateHash(),
        type: type,
        from: from,
        to: to || null,
        amount: amount,
        description: description,
        timestamp: new Date().toISOString(),
        block: currentBlockNumber,
        status: 'confirmed'
    };
    transactions.push(transaction);
    localStorage.setItem('transactions', JSON.stringify(transactions));
    return transaction.hash;
}

// Show Register/Login
function bindRegisterLink() {
    const link = document.getElementById('showRegister');
    if (!link) return;
    link.onclick = async function(e) {
        e.preventDefault();
        if (currentRole === 'admin') {
            showScreen('registerScreen');
        } else {
            try {
                if (!web3Manager.isConnected) {
                    await web3Manager.requestAccountAccess();
                }
                const emailInput = document.getElementById('loginEmail');
                const email = (emailInput && emailInput.value ? emailInput.value : '').trim().toLowerCase();
                // Require a valid email before self-registration
                const emailIsValid = /.+@.+\..+/.test(email);
                if (!emailIsValid) {
                    showAlert('Please enter a valid email to register as an employee.', 'error', 'alertContainer');
                    return;
                }
                const companyIdInput = document.getElementById('loginCompanyId');
                const companyId = (companyIdInput && companyIdInput.value ? companyIdInput.value : '').trim();
                if (!companyId) {
                    showAlert('Please enter your Company ID to register.', 'error', 'alertContainer');
                    return;
                }
                const company = await database.getCompany(companyId);
                if (!company) {
                    showAlert('Company not found. Please check the Company ID.', 'error', 'alertContainer');
                    return;
                }
                const existing = await database.getEmployeeByWallet(web3Manager.account);
                if (existing) { showAlert('Employee already registered', 'error', 'alertContainer'); return; }
                await database.createPendingEmployee({ name: 'Pending User', email, walletAddress: web3Manager.account, companyId });
                showAlert('Registered as employee. Waiting for company assignment.', 'success', 'alertContainer');
            } catch(err) {
                showAlert('Registration failed: ' + err.message, 'error', 'alertContainer');
            }
        }
    };
}

document.getElementById('showLogin').addEventListener('click', function(e) {
    e.preventDefault();
    showScreen('loginScreen');
});

// Logout / Disconnect Wallet
async function logout() {
    try {
        // best-effort record
        if (currentUser) {
            await database.logTransaction({
                hash: `logout_${Date.now()}`,
                type: `${currentRole}_logout`,
                from: web3Manager?.account || null,
                to: null,
                amount: 0,
                companyId: currentRole === 'admin' ? currentCompany?.id : currentUser?.companyId,
                employeeId: currentRole === 'employee' ? currentUser?.id : null,
                blockNumber: 0,
                gasUsed: 0,
                gasPrice: 0,
                status: 'confirmed',
                description: 'User logout'
            });
        }
    } catch (_) {}

    // Clear app state
    currentUser = null;
    currentCompany = null;
    if (web3Manager) {
        web3Manager.handleDisconnect();
    }

    // Reset UI
    showScreen('loginScreen');
    const form = document.getElementById('loginForm');
    if (form) form.reset();
}

// Admin Dashboard Functions
async function loadAdminDashboard() {
    try {
        if (!currentCompany) {
            console.error('No company data available');
            return;
        }

        // Get company employees from database
        const employees = await database.getCompanyEmployees(currentCompany.id);
        
        // Calculate stats
        const activeContracts = employees.filter(e => e.contractAddress).length;
        const totalShares = employees.reduce((sum, emp) => sum + (emp.totalShares || 0), 0);
        const distributed = employees.reduce((sum, emp) => {
            if (emp.vestingSchedule && emp.vestingSchedule.length > 0) {
                return sum + calculateDistributedTokens(emp);
            }
            return sum;
        }, 0);
        const pending = totalShares - distributed;

        document.getElementById('adminTotalEmployees').textContent = activeContracts;
        document.getElementById('adminTotalShares').textContent = totalShares.toLocaleString();
        document.getElementById('adminDistributed').textContent = distributed.toLocaleString();
        document.getElementById('adminPending').textContent = pending.toLocaleString();

        // Load table
        const tbody = document.getElementById('employeeTableBody');
        tbody.innerHTML = '';

        employees.forEach(emp => {
            const distributed = emp.vestingSchedule ? calculateDistributedTokens(emp) : 0;
            const status = (emp.status || '').toLowerCase() === 'active' ? 'Active' : 'Pending';
            
            const row = `
                <tr>
                    <td>${emp.name}</td>
                    <td class="wallet-address-cell">${emp.walletAddress.substring(0, 10)}...${emp.walletAddress.substring(32)}</td>
                    <td class="wallet-address-cell">${emp.contractAddress ? emp.contractAddress.substring(0, 10) + '...' : 'Not deployed'}</td>
                    <td>${emp.totalShares || 0}</td>
                    <td>${distributed}</td>
                    <td><span class="status-badge ${status === 'Active' ? 'status-active' : 'status-pending'}">${status}</span></td>
                    <td>
                        <div class="action-btns">
                            <button class="btn-icon btn-view" onclick="viewEmployee('${emp.id}')">View</button>
                            <button class="btn-icon btn-edit" onclick="editEmployee('${emp.id}')">Edit</button>
                            <button class="btn-icon btn-delete" onclick="deleteEmployee('${emp.id}')">Delete</button>
                        </div>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        });

        // Load company transactions
        await loadCompanyTransactions();
    } catch (error) {
        console.error('Failed to load admin dashboard:', error);
        showAlert('Failed to load dashboard data', 'error', 'alertContainer');
    }
}

// Load company transactions
async function loadCompanyTransactions() {
    try {
        const transactions = await database.getCompanyTransactions(currentCompany.id);
        
        // Update transaction count in header
        const txCountElement = document.querySelector('.header-actions .btn-blockchain');
        if (txCountElement) {
            txCountElement.innerHTML = `
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M12 2L2 7v10c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-10-5z"/>
                </svg>
                Blockchain Ledger (${transactions.length})
            `;
        }
    } catch (error) {
        console.error('Failed to load company transactions:', error);
    }
}

// Calculate distributed tokens based on vesting schedule
function calculateDistributedTokens(employee) {
    if (!employee.vestingSchedule || employee.vestingSchedule.length === 0) return 0;
    
    const today = new Date();
    let distributed = 0;
    
    employee.vestingSchedule.forEach(schedule => {
        const vestingDate = new Date(schedule.date);
        if (vestingDate <= today) {
            distributed += schedule.amount;
        }
    });
    
    return distributed;
}

// Format date
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// Show Add Employee Modal
function showAddEmployeeModal() {
    document.getElementById('modalTitle').textContent = 'Deploy New ESOP Smart Contract';
    document.getElementById('employeeForm').reset();
    document.getElementById('employeeId').value = '';
    document.getElementById('empFormContractAddress').value = 'Not deployed yet';

    // Update button text for creating
    const submitBtn = document.getElementById('employeeFormSubmitBtn');
    submitBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M12 2L2 7v10c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-10-5z"/>
        </svg>
        Deploy Smart Contract
    `;
    
    // Set minimum date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById('empFormGrantDate').min = tomorrow.toISOString().split('T')[0];
    document.getElementById('empFormGrantDate').value = tomorrow.toISOString().split('T')[0];
    
    // Add initial vesting period
    document.getElementById('vestingPeriods').innerHTML = '';
    addVestingPeriod();
    
    document.getElementById('employeeModal').classList.add('active');
}

// Add vesting period
function addVestingPeriod() {
    const container = document.getElementById('vestingPeriods');
    const periodCount = container.children.length + 1;
    
    const grantDate = document.getElementById('empFormGrantDate').value;
    const minDate = new Date(grantDate || new Date());
    minDate.setMonth(minDate.getMonth() + periodCount * 12);
    
    const periodHTML = `
        <div class="vesting-period-item" data-period="${periodCount}">
            <div class="period-number">Year ${periodCount}</div>
            <input type="number" placeholder="Tokens" min="1" class="period-amount" required>
            <input type="date" min="${minDate.toISOString().split('T')[0]}" class="period-date" required>
            <button type="button" class="btn-remove" onclick="removeVestingPeriod(this)">Remove</button>
        </div>
    `;
    
    container.insertAdjacentHTML('beforeend', periodHTML);
    updateAllocationStatus();
}

// Remove vesting period
function removeVestingPeriod(button) {
    button.parentElement.remove();
    updateVestingPeriodNumbers();
    updateAllocationStatus();
}

// Update vesting period numbers
function updateVestingPeriodNumbers() {
    const periods = document.querySelectorAll('.vesting-period-item');
    periods.forEach((period, index) => {
        period.querySelector('.period-number').textContent = `Year ${index + 1}`;
        period.dataset.period = index + 1;
    });
}

// Update allocation status
function updateAllocationStatus() {
    const totalShares = parseInt(document.getElementById('empFormTotalShares').value) || 0;
    const periods = document.querySelectorAll('.period-amount');
    let allocated = 0;
    
    periods.forEach(input => {
        allocated += parseInt(input.value) || 0;
    });
    
    document.getElementById('totalAllocated').textContent = allocated.toLocaleString();
    
    const statusElement = document.getElementById('allocationStatus');
    if (allocated === totalShares && totalShares > 0) {
        statusElement.textContent = '✓ Fully allocated';
        statusElement.className = 'status-text status-valid';
    } else if (allocated > totalShares) {
        statusElement.textContent = '✗ Over-allocated';
        statusElement.className = 'status-text status-invalid';
    } else if (allocated < totalShares) {
        statusElement.textContent = `${totalShares - allocated} tokens remaining`;
        statusElement.className = 'status-text';
    }
}

// Update allocation on input change
document.addEventListener('input', function(e) {
    if (e.target.classList.contains('period-amount') || e.target.id === 'empFormTotalShares') {
        updateAllocationStatus();
    }
});

// Close Modal
function closeEmployeeModal() {
    document.getElementById('employeeModal').classList.remove('active');
}

// Save Employee
document.getElementById('employeeForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    try {
        if (!currentCompany) throw new Error('No company in context');

        const employeeId = document.getElementById('employeeId').value;
        const isEdit = employeeId && employeeId.trim() !== '';

        // Validate vesting schedule
        const totalShares = parseInt(document.getElementById('empFormTotalShares').value);
        const vestingSchedule = [];
        let totalAllocated = 0;
        document.querySelectorAll('.vesting-period-item').forEach(item => {
            const amount = parseInt(item.querySelector('.period-amount').value);
            const date = item.querySelector('.period-date').value;
            vestingSchedule.push({ amount, date });
            totalAllocated += amount;
        });
        if (totalAllocated !== totalShares) {
            alert('Total allocated tokens must equal total ESOP tokens!');
            return;
        }
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let previousDate = new Date(document.getElementById('empFormGrantDate').value);
        for (let schedule of vestingSchedule) {
            const scheduleDate = new Date(schedule.date);
            if (scheduleDate <= today) { alert('All vesting dates must be in the future!'); return; }
            if (scheduleDate <= previousDate) { alert('Vesting dates must be sequential!'); return; }
            previousDate = scheduleDate;
        }

        const employeeWallet = document.getElementById('empFormWallet').value;
        const employeeData = {
            name: document.getElementById('empFormName').value,
            email: document.getElementById('empFormEmail').value,
            walletAddress: employeeWallet,
            totalShares,
            vestingSchedule,
            grantDate: document.getElementById('empFormGrantDate').value,
            notes: document.getElementById('empFormNotes').value
        };

        if (isEdit) {
            // Update existing employee
            await database.updateEmployee(employeeId, { ...employeeData, status: 'active' });
            alert('Employee updated successfully!');
        } else {
            // Create new employee with blockchain contract
            const { employeeId: newEmployeeId, transactionHash } = await web3Manager.addEmployee(currentCompany.id, employeeData);
            await database.updateEmployee(newEmployeeId, { status: 'active' });
            alert('Smart contract deployed and employee added successfully!');
        }

        closeEmployeeModal();
        await loadAdminDashboard();
    } catch (err) {
        console.error(err);
        alert('Failed to save employee: ' + err.message);
    }
});

// Edit Employee
async function editEmployee(id) {
    try {
        const employee = await database.getEmployeeById(id);
        
        if (employee) {
            document.getElementById('modalTitle').textContent = 'Edit ESOP Smart Contract';
            document.getElementById('employeeId').value = employee.id;
            document.getElementById('empFormName').value = employee.name;
            document.getElementById('empFormEmail').value = employee.email;
            document.getElementById('empFormWallet').value = employee.walletAddress;
            document.getElementById('empFormContractAddress').value = employee.contractAddress || 'Not deployed';
            document.getElementById('empFormTotalShares').value = employee.totalShares || 0;
            document.getElementById('empFormGrantDate').value = employee.grantDate || '';
            document.getElementById('empFormNotes').value = employee.notes || '';
            
            // Update button text for editing
            const submitBtn = document.getElementById('employeeFormSubmitBtn');
            submitBtn.innerHTML = `Update Employee Details`;
            
            // Load vesting schedule
            const container = document.getElementById('vestingPeriods');
            container.innerHTML = '';
            
            if (employee.vestingSchedule && employee.vestingSchedule.length > 0) {
                employee.vestingSchedule.forEach((schedule, index) => {
                    const periodHTML = `
                        <div class="vesting-period-item" data-period="${index + 1}">
                            <div class="period-number">Year ${index + 1}</div>
                            <input type="number" value="${schedule.amount}" placeholder="Tokens" min="1" class="period-amount" required>
                            <input type="date" value="${schedule.date}" class="period-date" required>
                            <button type="button" class="btn-remove" onclick="removeVestingPeriod(this)">Remove</button>
                        </div>
                    `;
                    container.insertAdjacentHTML('beforeend', periodHTML);
                });
            } else {
                addVestingPeriod();
            }
            
            updateAllocationStatus();
            document.getElementById('employeeModal').classList.add('active');
        }
    } catch (error) {
        console.error('Failed to load employee for editing:', error);
        showAlert('Failed to load employee data', 'error', 'alertContainer');
    }
}

// View Employee
async function viewEmployee(id) {
    try {
        const employee = await database.getEmployeeById(id);
        
        if (employee) {
            const distributed = calculateDistributedTokens(employee);
            const pending = (employee.totalShares || 0) - distributed;
            
            let scheduleInfo = '';
            if (employee.vestingSchedule && employee.vestingSchedule.length > 0) {
                scheduleInfo = '\n\nVesting Schedule:\n';
                employee.vestingSchedule.forEach((schedule, index) => {
                    const status = new Date(schedule.date) <= new Date() ? '✓' : '○';
                    scheduleInfo += `${status} Year ${index + 1}: ${schedule.amount} tokens on ${formatDate(schedule.date)}\n`;
                });
            }
            
            alert(`Smart Contract Details:
            
Employee: ${employee.name}
Email: ${employee.email}
Wallet: ${employee.walletAddress}
Contract: ${employee.contractAddress || 'Not deployed'}

Token Information:
Total Tokens: ${employee.totalShares || 0}
Distributed: ${distributed}
Locked: ${pending}
Grant Date: ${employee.grantDate ? formatDate(employee.grantDate) : 'Not set'}
Status: ${employee.status || 'pending'}
${scheduleInfo}

Notes: ${employee.notes || 'None'}`);
        }
    } catch (error) {
        console.error('Failed to load employee for viewing:', error);
        showAlert('Failed to load employee data', 'error', 'alertContainer');
    }
}

// Delete Employee
async function deleteEmployee(id) {
    if (confirm('Are you sure you want to delete this employee and destroy the smart contract?')) {
        try {
            const employee = await database.getEmployeeById(id);
            
            if (employee) {
                // Log transaction if contract exists
                if (employee.contractAddress) {
                    await database.logTransaction({
                        type: 'contract_destruction',
                        from: currentUser.walletAddress,
                        to: employee.contractAddress,
                        amount: 0,
                        description: `Destroyed ESOP contract for ${employee.name}`,
                        timestamp: new Date().toISOString(),
                        companyId: currentCompany.id,
                        employeeId: employee.id
                    });
                }
                
                // Delete employee from database
                await database.deleteEmployee(id);
                
                showAlert('Employee deleted successfully', 'success', 'alertContainer');
                loadAdminDashboard();
            }
        } catch (error) {
            console.error('Failed to delete employee:', error);
            showAlert('Failed to delete employee: ' + error.message, 'error', 'alertContainer');
        }
    }
}

// Employee Dashboard Functions
async function loadEmployeeDashboard() {
    const employee = await database.getEmployee(currentUser.id);
    if (!employee) return;

    // Update welcome and wallet info
    document.getElementById('empWelcome').textContent = `Welcome, ${employee.name}`;
    document.getElementById('empWalletAddress').textContent = employee.walletAddress || employee.wallet;
    document.getElementById('empContractAddress').textContent = employee.contractAddress || 'Not deployed';

    // Calculate data
    const distributed = calculateDistributedTokens(employee);
    const pending = (employee.totalShares || 0) - distributed;
    const percentage = employee.totalShares ? Math.round((distributed / employee.totalShares) * 100) : 0;
    
    // Calculate token value (mock calculation)
    const tokenPrice = 125; // $125 per token
    const totalValue = distributed * tokenPrice;

    // Update stats
    document.getElementById('empTotalShares').textContent = (employee.totalShares || 0).toLocaleString();
    document.getElementById('empReceivedShares').textContent = distributed.toLocaleString();
    document.getElementById('empPercentage').textContent = `${percentage}% vested`;
    document.getElementById('empTokenValue').textContent = totalValue.toLocaleString();
    
    // Calculate next distribution
    if (employee.vestingSchedule && employee.vestingSchedule.length > 0) {
        const today = new Date();
        const nextVesting = employee.vestingSchedule.find(s => new Date(s.date) > today);
        
        if (nextVesting) {
            document.getElementById('empNextShares').textContent = nextVesting.amount.toLocaleString();
            document.getElementById('empNextDate').textContent = formatDate(nextVesting.date);
        } else {
            document.getElementById('empNextShares').textContent = '0';
            document.getElementById('empNextDate').textContent = 'Fully vested';
        }
    } else {
        document.getElementById('empNextShares').textContent = '0';
        document.getElementById('empNextDate').textContent = 'No schedule';
    }

    // Update grant details
    document.getElementById('empGrantDate').textContent = employee.grantDate ? formatDate(employee.grantDate) : '-';
    
    if (employee.vestingSchedule && employee.vestingSchedule.length > 0) {
        const lastVesting = employee.vestingSchedule[employee.vestingSchedule.length - 1];
        const firstDate = new Date(employee.grantDate);
        const lastDate = new Date(lastVesting.date);
        const years = Math.ceil((lastDate - firstDate) / (365.25 * 24 * 60 * 60 * 1000));
        document.getElementById('empPeriod').textContent = `${years} Years`;
        document.getElementById('empCompletionDate').textContent = formatDate(lastVesting.date);
    } else {
        document.getElementById('empPeriod').textContent = '-';
        document.getElementById('empCompletionDate').textContent = '-';
    }

    // Update summary
    document.getElementById('empSummaryTotal').textContent = (employee.totalShares || 0).toLocaleString();
    document.getElementById('empSummaryReceived').textContent = distributed.toLocaleString();
    document.getElementById('empSummaryPending').textContent = pending.toLocaleString();
    document.getElementById('empSummaryNextDate').textContent = document.getElementById('empNextDate').textContent;

    // Update legend
    document.getElementById('empLegendReceived').textContent = distributed.toLocaleString();
    document.getElementById('empLegendPending').textContent = pending.toLocaleString();
    document.getElementById('empLegendTotal').textContent = (employee.totalShares || 0).toLocaleString();

    // Generate timeline
    generateTimeline(employee);

    // Generate pie chart
    generatePieChart(percentage);
}

// Generate Timeline
function generateTimeline(employee) {
    const timeline = document.getElementById('empTimeline');
    timeline.innerHTML = '';

    if (!employee.vestingSchedule || employee.vestingSchedule.length === 0) {
        timeline.innerHTML = '<p style="color: #718096;">No vesting schedule configured. Smart contract not deployed.</p>';
        return;
    }

    const today = new Date();

    // Contract deployment
    timeline.innerHTML += `
        <div class="timeline-item">
            <div class="timeline-dot completed"></div>
            <div class="timeline-content">
                <div class="timeline-date">${formatDate(employee.grantDate)}</div>
                <div class="timeline-title">Smart Contract Deployed</div>
                <div class="timeline-shares">${employee.totalShares.toLocaleString()} tokens minted</div>
                <div class="timeline-hash">Contract: ${employee.contractAddress}</div>
            </div>
        </div>
    `;

    // Vesting periods
    employee.vestingSchedule.forEach((schedule, index) => {
        const vestingDate = new Date(schedule.date);
        const isCompleted = today >= vestingDate;
        
        // Get transaction hash if distributed
        let txHash = '';
        if (isCompleted) {
            const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
            const tx = transactions.find(t => 
                t.type === 'distribution' && 
                t.to === employee.wallet && 
                t.amount === schedule.amount
            );
            txHash = tx ? tx.hash : generateHash();
        }

        timeline.innerHTML += `
            <div class="timeline-item">
                <div class="timeline-dot ${isCompleted ? 'completed' : 'upcoming'}"></div>
                <div class="timeline-content">
                    <div class="timeline-date">${formatDate(schedule.date)}</div>
                    <div class="timeline-title">Year ${index + 1} Distribution</div>
                    <div class="timeline-shares">${schedule.amount.toLocaleString()} tokens ${isCompleted ? 'transferred' : 'scheduled'}</div>
                    ${isCompleted ? `<div class="timeline-hash">Tx: ${txHash.substring(0, 20)}...</div>` : ''}
                    ${isCompleted ? '<div class="progress-bar"><div class="progress-fill" style="width: 100%"></div></div>' : ''}
                </div>
            </div>
        `;
        
        // Log distribution if completed and not already logged
        if (isCompleted && !txHash) {
            logTransaction('distribution', employee.contractAddress, employee.wallet, schedule.amount, 
                          `Automated token distribution - Year ${index + 1}`);
        }
    });
}

// Generate Pie Chart
function generatePieChart(percentage) {
    const chart = document.getElementById('empPieChart');
    const circumference = 2 * Math.PI * 90;
    const completedLength = (percentage / 100) * circumference;
    const remainingLength = circumference - completedLength;

    chart.innerHTML = `
        <circle cx="100" cy="100" r="90" fill="none" stroke="#48bb78" stroke-width="20" 
                stroke-dasharray="${completedLength} ${circumference}" transform="rotate(-90 100 100)"/>
        <circle cx="100" cy="100" r="90" fill="none" stroke="#cbd5e0" stroke-width="20" 
                stroke-dasharray="${remainingLength} ${circumference}" stroke-dashoffset="-${completedLength}" transform="rotate(-90 100 100)"/>
        <text x="100" y="95" text-anchor="middle" font-size="32" font-weight="bold" fill="#2d3748">${percentage}%</text>
        <text x="100" y="115" text-anchor="middle" font-size="14" fill="#718096">Vested</text>
    `;
}

// Show blockchain transactions
function showBlockchainTransactions() {
    const modal = document.getElementById('transactionsModal');
    modal.classList.add('active');
    loadTransactions();
}

// Show my transactions
function showMyTransactions() {
    const modal = document.getElementById('transactionsModal');
    modal.classList.add('active');
    loadTransactions(currentUser.wallet);
}

// Load transactions
function loadTransactions(filterWallet = null) {
    const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
    const tbody = document.getElementById('transactionsTableBody');
    tbody.innerHTML = '';
    
    let filtered = transactions;
    if (filterWallet) {
        filtered = transactions.filter(tx => tx.from === filterWallet || tx.to === filterWallet);
    }
    
    filtered.reverse().forEach(tx => {
        const row = `
            <tr>
                <td class="tx-hash">${tx.hash.substring(0, 20)}...</td>
                <td>${tx.type}</td>
                <td class="tx-hash">${tx.from ? tx.from.substring(0, 10) + '...' : '-'}</td>
                <td class="tx-hash">${tx.to ? tx.to.substring(0, 10) + '...' : '-'}</td>
                <td>${tx.amount || 0}</td>
                <td>${formatDate(tx.timestamp)}</td>
                <td><span class="tx-status tx-${tx.status}">${tx.status}</span></td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

// Close transactions modal
function closeTransactionsModal() {
    document.getElementById('transactionsModal').classList.remove('active');
}

// Copy wallet address
function copyWalletAddress() {
    const address = document.getElementById('empWalletAddress').textContent;
    navigator.clipboard.writeText(address);
    alert('Wallet address copied to clipboard!');
}

// Copy contract address
function copyContractAddress() {
    const address = document.getElementById('empContractAddress').textContent;
    if (address !== 'Not deployed') {
        navigator.clipboard.writeText(address);
        alert('Contract address copied to clipboard!');
    }
}

// View smart contract
function viewSmartContract() {
    const employee = JSON.parse(localStorage.getItem('employees') || '[]').find(e => e.id === currentUser.id);
    if (employee && employee.contractAddress) {
        alert(`Smart Contract Code:

pragma solidity ^0.8.0;

contract ESOP_${employee.name.replace(/\s/g, '_')} {
    address public beneficiary = ${employee.wallet};
    uint256 public totalTokens = ${employee.totalShares};
    uint256 public tokensReleased = ${calculateDistributedTokens(employee)};
    
    mapping(uint256 => VestingSchedule) public schedule;
    
    struct VestingSchedule {
        uint256 amount;
        uint256 releaseTime;
        bool released;
    }
    
    // Vesting schedule initialized...
    // Automated distribution enabled...
}`);
    }
}

// Initialize app when page loads
document.addEventListener('DOMContentLoaded', async function() {
    await initializeApp();
    showScreen('loginScreen');
    bindRegisterLink();
});

// Transaction search and filter
document.addEventListener('DOMContentLoaded', function() {
    const txSearch = document.getElementById('txSearch');
    const txFilter = document.getElementById('txFilter');
    
    if (txSearch) {
        txSearch.addEventListener('input', filterTransactions);
    }
    if (txFilter) {
        txFilter.addEventListener('change', filterTransactions);
    }
});

function filterTransactions() {
    const searchTerm = document.getElementById('txSearch').value.toLowerCase();
    const filterType = document.getElementById('txFilter').value;
    const rows = document.querySelectorAll('#transactionsTableBody tr');
    
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        const type = row.children[1].textContent.toLowerCase();
        
        const matchesSearch = searchTerm === '' || text.includes(searchTerm);
        const matchesFilter = filterType === 'all' || type === filterType;
        
        row.style.display = matchesSearch && matchesFilter ? '' : 'none';
    });
}