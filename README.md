# Blockchain ESOP Management System

A comprehensive Employee Stock Ownership Plan (ESOP) management system built on Ethereum blockchain with GCP integration, featuring data integrity verification and tamper detection.

## 🚀 Features

- **Real Blockchain Integration**: Deployed on Ethereum Sepolia Testnet
- **Smart Contracts**: Solidity-based ESOP token management
- **Database**: GCP Firestore for data storage
- **File Storage**: GCP Cloud Storage for documents
- **Data Integrity**: Cryptographic verification and tamper detection
- **MetaMask Integration**: Web3 wallet connectivity
- **Company-wise Organization**: Multi-tenant architecture

## 🏗️ Architecture

### Frontend
- HTML5, CSS3, JavaScript (ES6+)
- Responsive design with modern UI
- Real-time blockchain status updates

### Blockchain
- **Network**: Ethereum Sepolia Testnet
- **Smart Contracts**: 
  - `ESOPFactory.sol` - Company registration and token deployment
  - `ESOPToken.sol` - Individual company ESOP token management
- **Wallet**: MetaMask integration

### Backend Services
- **Database**: GCP Firestore
- **Storage**: GCP Cloud Storage
- **Authentication**: Wallet-based authentication

## 📋 Prerequisites

1. **MetaMask Wallet**: Install and configure MetaMask
2. **GCP Project**: Set up Google Cloud Platform project
3. **Node.js**: For development (optional)
4. **Web Server**: Any web server to host the application

## 🛠️ Setup Instructions

### 1. GCP Configuration

#### Create GCP Project
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project: `esop-473709`
3. Enable the following APIs:
   - Firestore API
   - Cloud Storage API
   - Firebase Authentication API

#### Configure Firestore
1. Go to Firestore Database
2. Create database in production mode
3. Set up security rules (see `firestore.rules`)

#### Configure Cloud Storage
1. Go to Cloud Storage
2. Create bucket: `esop-473709.appspot.com`
3. Set up CORS configuration

#### Get Firebase Configuration
1. Go to Project Settings > General
2. Add web app
3. Copy configuration object

### 2. Update Configuration Files

#### Update `database-structure.js`
```javascript
const firebaseConfig = {
    apiKey: "your-actual-api-key",
    authDomain: "esop-473709.firebaseapp.com",
    projectId: "esop-473709",
    storageBucket: "esop-473709.appspot.com",
    messagingSenderId: "your-actual-sender-id",
    appId: "your-actual-app-id"
};
```

#### Update `web3-integration.js`
```javascript
// Update contract addresses after deployment
const FACTORY_CONTRACT_ADDRESS = "0x..."; // Deploy ESOPFactory.sol
const FACTORY_ABI = [...]; // Add actual ABI
```

### 3. Deploy Smart Contracts

#### Using Remix IDE
1. Go to [Remix IDE](https://remix.ethereum.org/)
2. Create new file: `ESOPFactory.sol`
3. Copy contract code from `contracts/ESOPFactory.sol`
4. Compile with Solidity 0.8.19
5. Deploy to Sepolia Testnet
6. Copy contract address

#### Using Hardhat (Alternative)
```bash
npm install --save-dev hardhat
npx hardhat init
# Copy contracts to contracts/ folder
npx hardhat compile
npx hardhat run scripts/deploy.js --network sepolia
```

### 4. Configure MetaMask

1. Install MetaMask browser extension
2. Create or import wallet
3. Switch to Sepolia Testnet
4. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/)

### 5. Deploy Application

1. Upload all files to web server
2. Ensure HTTPS is enabled (required for MetaMask)
3. Update CORS settings in GCP
4. Test the application

## 🔧 Configuration

### Environment Variables
Create `.env` file (if using build tools):
```
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=esop-473709.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=esop-473709
VITE_FIREBASE_STORAGE_BUCKET=esop-473709.appspot.com
VITE_FACTORY_CONTRACT_ADDRESS=0x...
```

### Firestore Security Rules
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Companies collection
    match /companies/{companyId} {
      allow read, write: if request.auth != null && 
        request.auth.uid == resource.data.walletAddress;
    }
    
    // Employees collection
    match /employees/{employeeId} {
      allow read, write: if request.auth != null && 
        (request.auth.uid == resource.data.walletAddress || 
         request.auth.uid == get(/databases/$(database)/documents/companies/$(resource.data.companyId)).data.walletAddress);
    }
    
    // Transactions collection
    match /transactions/{transactionId} {
      allow read: if request.auth != null;
      allow write: if false; // Only system can write
    }
  }
}
```

## 🔒 Security Features

### Data Integrity Verification
- SHA-256 hashing for all data records
- Continuous monitoring for tampering
- Blockchain verification for critical data
- Automatic alerts for data inconsistencies

### Tamper Detection
- Real-time data integrity checks
- Blockchain transaction verification
- Cryptographic proof of data authenticity
- Audit trail for all changes

### Access Control
- Wallet-based authentication
- Role-based permissions (Admin/Employee)
- Company-wise data isolation
- Transaction-level security

## 📊 Database Schema

### Companies Collection
```javascript
{
  id: "company_timestamp",
  name: "Company Name",
  email: "company@email.com",
  walletAddress: "0x...",
  totalShares: 1000000,
  tokenSymbol: "ESOP",
  tokenName: "ESOP Token",
  contractAddress: "0x...",
  createdAt: "2024-01-01T00:00:00.000Z",
  lastUpdated: "2024-01-01T00:00:00.000Z",
  isActive: true,
  blockchainHash: "0x...",
  dataIntegrityHash: "sha256_hash"
}
```

### Employees Collection
```javascript
{
  id: "emp_timestamp",
  companyId: "company_timestamp",
  name: "Employee Name",
  email: "employee@email.com",
  walletAddress: "0x...",
  totalShares: 10000,
  vestingSchedule: [
    { amount: 2500, date: "2024-12-31" },
    { amount: 2500, date: "2025-12-31" }
  ],
  grantDate: "2024-01-01",
  contractAddress: "0x...",
  status: "active",
  createdAt: "2024-01-01T00:00:00.000Z",
  lastUpdated: "2024-01-01T00:00:00.000Z",
  blockchainHash: "0x...",
  dataIntegrityHash: "sha256_hash"
}
```

### Transactions Collection
```javascript
{
  id: "tx_timestamp",
  hash: "0x...",
  type: "deployment|distribution|transfer|login|logout",
  from: "0x...",
  to: "0x...",
  amount: 1000,
  companyId: "company_timestamp",
  employeeId: "emp_timestamp",
  blockNumber: 12345678,
  gasUsed: 21000,
  gasPrice: "20000000000",
  status: "confirmed|pending|failed",
  timestamp: "2024-01-01T00:00:00.000Z",
  description: "Transaction description",
  dataIntegrityHash: "sha256_hash"
}
```

## 🚀 Usage

### For Companies
1. Connect MetaMask wallet
2. Register company with details
3. Deploy ESOP smart contract
4. Add employees with vesting schedules
5. Monitor token distributions
6. View blockchain transactions

### For Employees
1. Connect MetaMask wallet
2. Login with registered wallet
3. View ESOP token balance
4. Check vesting schedule
5. Release vested tokens
6. View transaction history

## 🔍 Monitoring

### Data Integrity Dashboard
- Real-time integrity status
- Tampering alerts
- Blockchain verification status
- System health metrics

### Transaction Monitoring
- All blockchain transactions logged
- Gas usage tracking
- Transaction status monitoring
- Error handling and alerts

## 🛠️ Development

### Local Development
1. Clone repository
2. Set up local web server
3. Configure GCP credentials
4. Deploy contracts to testnet
5. Update configuration files
6. Test functionality

### Testing
- Unit tests for smart contracts
- Integration tests for Web3 functions
- Database integrity tests
- End-to-end user flow tests

## 📝 API Reference

### Web3 Manager
```javascript
// Initialize
const web3Manager = new Web3ESOPManager();
await web3Manager.initialize();

// Register company
const result = await web3Manager.registerCompany(companyData);

// Add employee
const result = await web3Manager.addEmployee(companyId, employeeData);

// Release tokens
const result = await web3Manager.releaseVestedTokens(employeeId);
```

### Database Manager
```javascript
// Initialize
const database = new ESOPDatabase();
await database.initializeFirestore();

// Create company
const company = await database.createCompany(companyData);

// Create employee
const employee = await database.createEmployee(employeeData, companyId);

// Log transaction
await database.logTransaction(transactionData);
```

### Data Integrity Manager
```javascript
// Initialize
const integrityManager = new DataIntegrityManager(web3Manager, database);
await integrityManager.initialize();

// Manual verification
await integrityManager.triggerManualVerification();

// Get status
const status = await integrityManager.getIntegrityStatus();
```

## 🐛 Troubleshooting

### Common Issues

1. **MetaMask Connection Failed**
   - Ensure MetaMask is installed and unlocked
   - Check if site is added to trusted sites
   - Verify network is set to Sepolia

2. **Firebase Connection Error**
   - Verify API keys are correct
   - Check CORS configuration
   - Ensure Firestore rules allow access

3. **Smart Contract Deployment Failed**
   - Check if wallet has enough ETH for gas
   - Verify contract code compiles without errors
   - Ensure correct network is selected

4. **Data Integrity Alerts**
   - Check if data was modified outside the system
   - Verify blockchain transaction status
   - Contact support if persistent

### Debug Mode
Enable debug logging by setting:
```javascript
localStorage.setItem('debug', 'true');
```

## 📞 Support

For technical support or questions:
- Create an issue in the repository
- Contact the development team
- Check the documentation

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🔄 Version History

- **v1.0.0** - Initial release with basic ESOP functionality
- **v1.1.0** - Added data integrity verification
- **v1.2.0** - Integrated GCP services
- **v1.3.0** - Enhanced security and monitoring

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Create Pull Request

## 📚 Additional Resources

- [Ethereum Documentation](https://ethereum.org/developers/)
- [Web3.js Documentation](https://web3js.readthedocs.io/)
- [Firebase Documentation](https://firebase.google.com/docs)
- [Solidity Documentation](https://docs.soliditylang.org/)
