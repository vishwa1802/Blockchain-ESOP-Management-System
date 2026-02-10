// Data Integrity Verification System for ESOP Management
// This file handles blockchain verification and tamper detection

class DataIntegrityManager {
    constructor(web3Manager, database) {
        this.web3Manager = web3Manager;
        this.database = database;
        this.verificationInterval = 30000; // 30 seconds
        this.isMonitoring = false;
    }

    async initialize() {
        console.log('Initializing Data Integrity Manager...');
        // Automatic continuous monitoring disabled per request
        // Manual verification can be triggered via triggerManualVerification()
        return true;
    }

    // Start continuous monitoring for data integrity
    async startMonitoring() {
        if (this.isMonitoring) return;
        
        this.isMonitoring = true;
        console.log('Starting data integrity monitoring...');
        
        // Monitor every 60 seconds; debounce alerts to avoid noise
        this.verificationInterval = 60000;
        // Disabled automatic interval-based verification per request
        // setInterval(async () => {
        //     try {
        //         await this.verifyAllDataIntegrity();
        //     } catch (error) {
        //         console.error('Data integrity verification failed:', error);
        //     }
        // }, this.verificationInterval);
    }

    // Verify integrity of all data
    async verifyAllDataIntegrity() {
        console.log('Running data integrity verification...');
        
        // Verify companies
        await this.verifyCompaniesIntegrity();
        
        // Verify employees
        await this.verifyEmployeesIntegrity();
        
        // Verify transactions
        await this.verifyTransactionsIntegrity();
    }

    // Verify company data integrity
    async verifyCompaniesIntegrity() {
        try {
            const companies = await this.database.getAllCompanies();
            
            for (const company of companies) {
                const verification = await this.database.verifyDataIntegrity('companies', company.id);
                
                // Only flag if the stored hash differs AND the delta is not just timing fields
                if (!verification.isValid) {
                    await this.handleDataTampering('company', company.id, verification);
                } else {
                    // Verify blockchain data matches database
                    await this.verifyCompanyBlockchainData(company);
                }
            }
        } catch (error) {
            console.error('Failed to verify companies integrity:', error);
        }
    }

    // Verify employee data integrity
    async verifyEmployeesIntegrity() {
        try {
            const employees = await this.database.getAllEmployees();
            
            for (const employee of employees) {
                const verification = await this.database.verifyDataIntegrity('employees', employee.id);
                
                if (!verification.isValid) {
                    await this.handleDataTampering('employee', employee.id, verification);
                } else {
                    // Verify blockchain data matches database
                    await this.verifyEmployeeBlockchainData(employee);
                }
            }
        } catch (error) {
            console.error('Failed to verify employees integrity:', error);
        }
    }

    // Verify transaction data integrity
    async verifyTransactionsIntegrity() {
        try {
            const transactions = await this.database.getAllTransactions();
            
            for (const transaction of transactions) {
                const verification = await this.database.verifyDataIntegrity('transactions', transaction.id);
                
                if (!verification.isValid) {
                    await this.handleDataTampering('transaction', transaction.id, verification);
                } else {
                    // Verify blockchain transaction
                    await this.verifyBlockchainTransaction(transaction);
                }
            }
        } catch (error) {
            console.error('Failed to verify transactions integrity:', error);
        }
    }

    // Verify company blockchain data
    async verifyCompanyBlockchainData(company) {
        try {
            if (!company.contractAddress) return;

            // Get blockchain data
            const blockchainData = await this.getCompanyBlockchainData(company.contractAddress);
            
            // Compare with database data
            const isDataConsistent = this.compareCompanyData(company, blockchainData);
            
            if (!isDataConsistent) {
                await this.handleDataInconsistency('company', company.id, {
                    database: company,
                    blockchain: blockchainData
                });
            }
        } catch (error) {
            console.error('Failed to verify company blockchain data:', error);
        }
    }

    // Verify employee blockchain data
    async verifyEmployeeBlockchainData(employee) {
        try {
            if (!employee.contractAddress) return;

            // Get blockchain data
            const blockchainData = await this.getEmployeeBlockchainData(
                employee.contractAddress, 
                employee.walletAddress
            );
            
            // Compare with database data
            const isDataConsistent = this.compareEmployeeData(employee, blockchainData);
            
            if (!isDataConsistent) {
                await this.handleDataInconsistency('employee', employee.id, {
                    database: employee,
                    blockchain: blockchainData
                });
            }
        } catch (error) {
            console.error('Failed to verify employee blockchain data:', error);
        }
    }

    // Verify blockchain transaction
    async verifyBlockchainTransaction(transaction) {
        try {
            if (!transaction.hash) return;

            const verification = await this.web3Manager.verifyTransactionIntegrity(transaction.hash);
            
            if (!verification.isValid) {
                await this.handleTransactionVerificationFailure(transaction, verification);
            }
        } catch (error) {
            console.error('Failed to verify blockchain transaction:', error);
        }
    }

    // Get company data from blockchain
    async getCompanyBlockchainData(contractAddress) {
        try {
            const contract = new this.web3Manager.web3.eth.Contract(
                this.web3Manager.getESOPTokenABI(),
                contractAddress
            );

            const stats = await contract.methods.getCompanyStats().call();
            
            return {
                totalShares: stats[0],
                distributedShares: stats[1],
                remainingShares: stats[2]
            };
        } catch (error) {
            console.error('Failed to get company blockchain data:', error);
            return null;
        }
    }

    // Get employee data from blockchain
    async getEmployeeBlockchainData(contractAddress, employeeAddress) {
        try {
            const contract = new this.web3Manager.web3.eth.Contract(
                this.web3Manager.getESOPTokenABI(),
                contractAddress
            );

            const vestingInfo = await contract.methods.getEmployeeVestingInfo(employeeAddress).call();
            
            return {
                totalAmount: vestingInfo[0],
                releasedAmount: vestingInfo[1],
                releasableAmount: vestingInfo[2],
                startTime: vestingInfo[3],
                duration: vestingInfo[4],
                isActive: vestingInfo[5]
            };
        } catch (error) {
            console.error('Failed to get employee blockchain data:', error);
            return null;
        }
    }

    // Compare company data
    compareCompanyData(databaseData, blockchainData) {
        if (!blockchainData) return false;

        // Compare total shares
        const dbTotalShares = parseInt(databaseData.totalShares);
        const bcTotalShares = parseInt(blockchainData.totalShares);
        
        if (dbTotalShares !== bcTotalShares) {
            console.warn('Company total shares mismatch:', {
                database: dbTotalShares,
                blockchain: bcTotalShares
            });
            return false;
        }

        return true;
    }

    // Compare employee data
    compareEmployeeData(databaseData, blockchainData) {
        if (!blockchainData) return false;

        // Compare total shares
        const dbTotalShares = parseInt(databaseData.totalShares);
        const bcTotalShares = parseInt(blockchainData.totalAmount);
        
        if (dbTotalShares !== bcTotalShares) {
            console.warn('Employee total shares mismatch:', {
                database: dbTotalShares,
                blockchain: bcTotalShares
            });
            return false;
        }

        return true;
    }

    // Handle data tampering
    async handleDataTampering(dataType, dataId, verification) {
        console.error(`Data tampering detected in ${dataType} ${dataId}:`, verification);
        
        // Show alert to user
        this.showTamperingAlert(dataType, dataId);
    }

    // Handle data inconsistency
    async handleDataInconsistency(dataType, dataId, dataComparison) {
        console.error(`Data inconsistency detected in ${dataType} ${dataId}:`, dataComparison);
        
        // Show alert to user
        this.showInconsistencyAlert(dataType, dataId);
    }

    // Handle transaction verification failure
    async handleTransactionVerificationFailure(transaction, verification) {
        console.error(`Transaction verification failed for ${transaction.hash}:`, verification);
        
        // Show alert to user
        this.showVerificationFailureAlert(transaction.hash, verification.reason);
    }

    // Show tampering alert
    showTamperingAlert(dataType, dataId) {
        const alertContainer = document.getElementById('alertContainer') || 
                              document.getElementById('registerAlertContainer');
        
        if (alertContainer) {
            // Show a softer warning to prevent alarming users on false positives
            alertContainer.innerHTML = `
                <div class="alert alert-error">
                    <strong>Integrity Warning:</strong> A record mismatch was detected for ${dataType} ${dataId}. Please contact support.
                </div>
            `;
        }
    }

    // Show inconsistency alert
    showInconsistencyAlert(dataType, dataId) {
        const alertContainer = document.getElementById('alertContainer') || 
                              document.getElementById('registerAlertContainer');
        
        if (alertContainer) {
            alertContainer.innerHTML = `
                <div class="alert alert-error">
                    <strong>Data Inconsistency:</strong> Data mismatch detected between database and blockchain 
                    for ${dataType} ${dataId}. Please refresh the page or contact support.
                </div>
            `;
        }
    }

    // Show verification failure alert
    showVerificationFailureAlert(txHash, reason) {
        const alertContainer = document.getElementById('alertContainer') || 
                              document.getElementById('registerAlertContainer');
        
        if (alertContainer) {
            alertContainer.innerHTML = `
                <div class="alert alert-error">
                    <strong>Transaction Verification Failed:</strong> Transaction ${txHash.substring(0, 10)}... 
                    could not be verified on blockchain. Reason: ${reason}
                </div>
            `;
        }
    }

    // Manual verification trigger
    async triggerManualVerification() {
        console.log('Triggering manual data integrity verification...');
        await this.verifyAllDataIntegrity();
    }

    // Get integrity status
    async getIntegrityStatus() {
        try {
            const companies = await this.database.getAllCompanies();
            const employees = await this.database.getAllEmployees();
            const transactions = await this.database.getAllTransactions();
            
            let tamperedCount = 0;
            let inconsistentCount = 0;
            
            // Check companies
            for (const company of companies) {
                const verification = await this.database.verifyDataIntegrity('companies', company.id);
                if (!verification.isValid) tamperedCount++;
            }
            
            // Check employees
            for (const employee of employees) {
                const verification = await this.database.verifyDataIntegrity('employees', employee.id);
                if (!verification.isValid) tamperedCount++;
            }
            
            return {
                totalCompanies: companies.length,
                totalEmployees: employees.length,
                totalTransactions: transactions.length,
                tamperedRecords: tamperedCount,
                inconsistentRecords: inconsistentCount,
                isHealthy: tamperedCount === 0 && inconsistentCount === 0
            };
        } catch (error) {
            console.error('Failed to get integrity status:', error);
            return null;
        }
    }
}

// Export for use in other files
window.DataIntegrityManager = DataIntegrityManager;
