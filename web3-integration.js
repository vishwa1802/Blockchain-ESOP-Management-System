// Web3.js Integration with MetaMask for ESOP Management System
// This file handles all blockchain interactions

class Web3ESOPManager {
    constructor() {
        this.web3 = null;
        this.account = null;
        this.chainId = null;
        this.contracts = {};
        this.database = null;
        this.isConnected = false;
    }

    async initialize() {
        try {
            // Check if MetaMask is installed
            if (typeof window.ethereum === 'undefined') {
                throw new Error('MetaMask is not installed. Please install MetaMask to continue.');
            }

            // Initialize Web3
            this.web3 = new Web3(window.ethereum);
            // Configure deployed ESOPFactory (Sepolia)
            const FACTORY_CONTRACT_ADDRESS = "......................";
            const factoryABI = window.ESOPFactoryABI;
            
            // Initialize database
            this.database = new ESOPDatabase();
            await this.database.initializeFirestore();

            // Request account access
            await this.requestAccountAccess();
            
            // Instantiate Factory contract at provided address
            try {
                this.contracts.factory = new this.web3.eth.Contract(factoryABI, FACTORY_CONTRACT_ADDRESS);
            } catch (factoryErr) {
                console.error('Failed to instantiate ESOPFactory:', factoryErr);
                throw factoryErr;
            }
            
            // Set up event listeners
            this.setupEventListeners();
            
            console.log('Web3 ESOP Manager initialized successfully');
            return true;
        } catch (error) {
            console.error('Failed to initialize Web3 ESOP Manager:', error);
            throw error;
        }
    }

    async requestAccountAccess() {
        try {
            const accounts = await window.ethereum.request({ 
                method: 'eth_requestAccounts' 
            });
            
            if (accounts.length === 0) {
                throw new Error('No accounts found');
            }

            this.account = accounts[0];
            this.chainId = await window.ethereum.request({ method: 'eth_chainId' });
            this.isConnected = true;
            
            console.log('Connected to account:', this.account);
            console.log('Chain ID:', this.chainId);
            
            return this.account;
        } catch (error) {
            console.error('Failed to connect to MetaMask:', error);
            throw error;
        }
    }

    setupEventListeners() {
        // Account change listener
        window.ethereum.on('accountsChanged', (accounts) => {
            if (accounts.length === 0) {
                this.handleDisconnect();
            } else {
                this.account = accounts[0];
                this.updateUI();
            }
        });

        // Chain change listener
        window.ethereum.on('chainChanged', (chainId) => {
            this.chainId = chainId;
            this.updateUI();
            // Reload page to ensure proper chain handling
            window.location.reload();
        });
    }

    handleDisconnect() {
        this.account = null;
        this.isConnected = false;
        this.updateUI();
    }

    updateUI() {
        // Update UI elements with current account and chain info
        const walletElement = document.getElementById('empWalletAddress');
        if (walletElement) {
            walletElement.textContent = this.account ? this.formatAddress(this.account) : 'Not connected';
        }

        const chainElement = document.getElementById('currentChain');
        if (chainElement) {
            chainElement.textContent = this.getChainName(this.chainId);
        }
    }

    formatAddress(address) {
        if (!address) return 'Not connected';
        return `${address.substring(0, 6)}...${address.substring(38)}`;
    }

    getChainName(chainId) {
        const chains = {
            '0x1': 'Ethereum Mainnet',
            '0xaa36a7': 'Sepolia Testnet',
            '0x5': 'Goerli Testnet',
            '0x89': 'Polygon Mainnet'
        };
        return chains[chainId] || `Chain ${chainId}`;
    }

    // Contract setup helpers
    async deployESOPFactory() {
        try {
            const factoryABI = window.ESOPFactoryABI; // load full ABI from abi.js
            const factoryBytecode = window.ESOPFactoryBytecode; // optional: set in abi.js if deploying from app
            if (!factoryABI) throw new Error('ESOPFactory ABI not loaded. Ensure abi.js is included.');
            if (!factoryBytecode) throw new Error('Factory bytecode not provided. Deploy via Remix or set window.ESOPFactoryBytecode.');

            const factoryContract = new this.web3.eth.Contract(factoryABI);
            
            const deployTx = factoryContract.deploy({
                data: factoryBytecode
            });

            const gasEstimate = await deployTx.estimateGas();
            const gasPrice = await this.web3.eth.getGasPrice();

            const deployedContract = await deployTx.send({
                from: this.account,
                gas: gasEstimate,
                gasPrice: gasPrice
            });

            this.contracts.factory = deployedContract;
            
            // Log transaction to database
            await this.database.logTransaction({
                hash: deployedContract.transactionHash,
                type: 'factory_deployment',
                from: this.account,
                to: deployedContract.options.address,
                amount: 0,
                companyId: null,
                employeeId: null,
                blockNumber: await this.web3.eth.getBlockNumber(),
                gasUsed: gasEstimate,
                gasPrice: gasPrice,
                status: 'confirmed',
                description: 'ESOP Factory contract deployed'
            });

            return deployedContract.options.address;
        } catch (error) {
            console.error('Failed to deploy ESOP Factory:', error);
            throw error;
        }
    }

    setFactoryAddress(address) {
        if (!window.ESOPFactoryABI) {
            throw new Error('ESOPFactory ABI not loaded. Ensure abi.js is included.');
        }
        this.contracts.factory = new this.web3.eth.Contract(window.ESOPFactoryABI, address);
        return address;
    }

    async registerCompany(companyData) {
        try {
            if (!this.contracts.factory) {
                throw new Error('Factory contract not deployed');
            }
            // Validate inputs to avoid EVM revert
            if (!companyData.name || !companyData.tokenName || !companyData.tokenSymbol) {
                throw new Error('Name, Token Name and Token Symbol are required');
            }
            if (!companyData.totalShares || Number(companyData.totalShares) <= 0) {
                throw new Error('Total shares must be greater than 0');
            }
            if (companyData.decimals == null || Number(companyData.decimals) < 0 || Number(companyData.decimals) > 18) {
                throw new Error('Decimals must be between 0 and 18');
            }

            // Check if this wallet is already registered
            const already = await this.contracts.factory.methods.isCompanyRegistered(this.account).call();
            if (already) {
                throw new Error('This wallet is already registered as a company');
            }

            const tx = this.contracts.factory.methods.registerCompany(
                companyData.name,
                companyData.tokenName,
                companyData.tokenSymbol,
                companyData.totalShares,
                companyData.decimals
            );

            let gasEstimate;
            try {
                gasEstimate = await tx.estimateGas({ from: this.account });
            } catch (estErr) {
                // Give a clearer hint when eth_call detects a revert
                throw new Error('Transaction likely to revert. Possible reasons: already registered wallet, empty fields, or wrong chain.');
            }

            const baseGasPrice = await this.web3.eth.getGasPrice();
            // web3 v4: use BigInt instead of toBN
            const gasPrice = (BigInt(baseGasPrice) * 12n / 10n).toString(); // +20%
            const gasLimit = Math.floor(Number(gasEstimate) * 1.2);

            // Build calldata explicitly to avoid empty-data transactions
            let result;
            try {
                // Preferred: use contract.send to get decoded events
                result = await tx.send({
                    from: this.account,
                    gas: gasLimit,
                    gasPrice
                });
            } catch (sendErr) {
                // Fallback: manual send with encodeABI (in case some providers need it)
                const data = tx.encodeABI();
                if (!data || data === '0x') {
                    throw new Error('Factory ABI/method encoding failed (empty calldata). Ensure abi.js has the full ESOPFactory ABI.');
                }
                result = await this.web3.eth.sendTransaction({
                    from: this.account,
                    to: this.contracts.factory.options.address,
                    gas: gasLimit,
                    gasPrice,
                    data
                });
            }

            // Get the deployed token contract address (handle both decoded/undefined events)
            let tokenContractAddress = null;
            if (result && result.events && result.events.CompanyRegistered && result.events.CompanyRegistered.returnValues) {
                tokenContractAddress = result.events.CompanyRegistered.returnValues.tokenContract;
            }
            if (!tokenContractAddress) {
                // Query factory for the token address as a fallback
                tokenContractAddress = await this.contracts.factory.methods.getCompanyTokenContract(this.account).call();
            }

            // Store company data in database
            const companyDoc = await this.database.createCompany({
                ...companyData,
                contractAddress: tokenContractAddress,
                blockchainHash: result.transactionHash
            });

            // Log transaction
            await this.database.logTransaction({
                hash: result.transactionHash,
                type: 'company_registration',
                from: this.account,
                to: tokenContractAddress,
                amount: 0,
                companyId: companyDoc.id,
                employeeId: null,
                blockNumber: result.blockNumber,
                gasUsed: result.gasUsed,
                gasPrice: gasPrice,
                status: 'confirmed',
                description: `Company ${companyData.name} registered`
            });

            return {
                companyId: companyDoc.id,
                tokenContractAddress: tokenContractAddress,
                transactionHash: result.transactionHash
            };
        } catch (error) {
            console.error('Failed to register company:', error);
            throw error;
        }
    }

    async addEmployee(companyId, employeeData) {
        try {
            const company = await this.database.getCompany(companyId);
            if (!company) {
                throw new Error('Company not found');
            }

            const tokenContract = new this.web3.eth.Contract(
                this.getESOPTokenABI(),
                company.contractAddress
            );

            // Calculate vesting duration in seconds
            const vestingDuration = this.calculateVestingDuration(employeeData.vestingSchedule);

            const tx = tokenContract.methods.addEmployee(
                employeeData.walletAddress,
                employeeData.totalShares,
                vestingDuration
            );

            const gasEstimate = await tx.estimateGas({ from: this.account });
            const gasPrice = await this.web3.eth.getGasPrice();

            const result = await tx.send({
                from: this.account,
                gas: gasEstimate,
                gasPrice: gasPrice
            });

            // Store employee data in database
            const employeeDoc = await this.database.createEmployee({
                ...employeeData,
                contractAddress: company.contractAddress,
                blockchainHash: result.transactionHash
            }, companyId);

            // Log transaction
            await this.database.logTransaction({
                hash: result.transactionHash,
                type: 'employee_added',
                from: this.account,
                to: employeeData.walletAddress,
                amount: employeeData.totalShares,
                companyId: companyId,
                employeeId: employeeDoc.id,
                blockNumber: result.blockNumber,
                gasUsed: result.gasUsed,
                gasPrice: gasPrice,
                status: 'confirmed',
                description: `Employee ${employeeData.name} added to ESOP`
            });

            return {
                employeeId: employeeDoc.id,
                transactionHash: result.transactionHash
            };
        } catch (error) {
            console.error('Failed to add employee:', error);
            throw error;
        }
    }

    async releaseVestedTokens(employeeId) {
        try {
            const employee = await this.database.getEmployee(employeeId);
            if (!employee) {
                throw new Error('Employee not found');
            }

            const tokenContract = new this.web3.eth.Contract(
                this.getESOPTokenABI(),
                employee.contractAddress
            );

            const tx = tokenContract.methods.releaseVestedTokens(employee.walletAddress);

            const gasEstimate = await tx.estimateGas({ from: this.account });
            const gasPrice = await this.web3.eth.getGasPrice();

            const result = await tx.send({
                from: this.account,
                gas: gasEstimate,
                gasPrice: gasPrice
            });

            // Log transaction
            await this.database.logTransaction({
                hash: result.transactionHash,
                type: 'tokens_released',
                from: employee.contractAddress,
                to: employee.walletAddress,
                amount: result.events.TokensVested.returnValues.amount,
                companyId: employee.companyId,
                employeeId: employeeId,
                blockNumber: result.blockNumber,
                gasUsed: result.gasUsed,
                gasPrice: gasPrice,
                status: 'confirmed',
                description: `Vested tokens released to ${employee.name}`
            });

            return {
                transactionHash: result.transactionHash,
                amount: result.events.TokensVested.returnValues.amount
            };
        } catch (error) {
            console.error('Failed to release vested tokens:', error);
            throw error;
        }
    }

    // Utility functions
    calculateVestingDuration(vestingSchedule) {
        if (!vestingSchedule || vestingSchedule.length === 0) {
            return 0;
        }

        const lastVesting = vestingSchedule[vestingSchedule.length - 1];
        const startDate = new Date(vestingSchedule[0].date);
        const endDate = new Date(lastVesting.date);
        
        return Math.floor((endDate - startDate) / 1000); // Convert to seconds
    }

    getESOPTokenABI() {
        return [
            "function addEmployee(address employee, uint256 totalAmount, uint256 vestingDuration) external",
            "function releaseVestedTokens(address employee) external",
            "function getReleasableAmount(address employee) external view returns (uint256)",
            "function getTotalVestedAmount(address employee) external view returns (uint256)",
            "function getEmployeeVestingInfo(address employee) external view returns (uint256, uint256, uint256, uint256, uint256, bool)",
            "function getCompanyStats() external view returns (uint256, uint256, uint256)",
            "event EmployeeAdded(address indexed employee, uint256 totalShares, uint256 vestingDuration)",
            "event TokensVested(address indexed employee, uint256 amount, uint256 timestamp)"
        ];
    }

    // Data integrity verification
    async verifyTransactionIntegrity(txHash) {
        try {
            const receipt = await this.web3.eth.getTransactionReceipt(txHash);
            if (!receipt) {
                return { isValid: false, reason: 'Transaction not found' };
            }

            const block = await this.web3.eth.getBlock(receipt.blockNumber);
            const currentBlock = await this.web3.eth.getBlockNumber();
            const confirmations = currentBlock - receipt.blockNumber;

            return {
                isValid: receipt.status,
                blockNumber: receipt.blockNumber,
                confirmations: confirmations,
                gasUsed: receipt.gasUsed,
                timestamp: new Date(block.timestamp * 1000).toISOString()
            };
        } catch (error) {
            console.error('Failed to verify transaction:', error);
            return { isValid: false, reason: error.message };
        }
    }

    // Get current network info
    async getNetworkInfo() {
        try {
            const chainId = await this.web3.eth.getChainId();
            const blockNumber = await this.web3.eth.getBlockNumber();
            const gasPrice = await this.web3.eth.getGasPrice();
            
            return {
                chainId: chainId,
                chainName: this.getChainName('0x' + chainId.toString(16)),
                blockNumber: blockNumber,
                gasPrice: this.web3.utils.fromWei(gasPrice, 'gwei') + ' Gwei'
            };
        } catch (error) {
            console.error('Failed to get network info:', error);
            throw error;
        }
    }
}

// Export for use in other files
window.Web3ESOPManager = Web3ESOPManager;
