// GCP Firestore Database Structure for ESOP Management System
// This file defines the database schema and helper functions

class ESOPDatabase {
    constructor() {
        this.db = null;
        this.initializeFirestore();
    }

    async initializeFirestore() {
        // Initialize Firestore
        const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js');
        const { getFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, orderBy, addDoc, updateDoc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js');

        // Expose Firestore helpers globally so class methods can use them
        // without re-importing (prevents "query is not defined" at call sites)
        const g = (typeof window !== 'undefined') ? window : globalThis;
        g.getFirestore = getFirestore;
        g.collection = collection;
        g.doc = doc;
        g.setDoc = setDoc;
        g.getDoc = getDoc;
        g.getDocs = getDocs;
        g.query = query;
        g.where = where;
        g.orderBy = orderBy;
        g.addDoc = addDoc;
        g.updateDoc = updateDoc;
        g.deleteDoc = deleteDoc;
        
        const firebaseConfig = {
            apiKey: ".................",
            authDomain: ".................",
            projectId: "................",
            storageBucket: "....................",
            messagingSenderId: "....................",
            appId: "....................",
            measurementId: "...................."
          };

        const app = initializeApp(firebaseConfig);
        this.db = getFirestore(app);
    }

    // Company Collection Structure
    async createCompany(companyData) {
        const slug = (companyData.name || 'company').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const companyId = `company_${slug}_${Date.now()}`;
        const companyDoc = {
            id: companyId,
            name: companyData.name,
            email: companyData.email,
            walletAddress: companyData.walletAddress,
            totalShares: companyData.totalShares,
            tokenSymbol: companyData.tokenSymbol,
            tokenName: companyData.tokenName,
            contractAddress: companyData.contractAddress,
            createdAt: new Date().toISOString(),
            lastUpdated: new Date().toISOString(),
            isActive: true,
            blockchainHash: companyData.blockchainHash || 'pending',
            dataIntegrityHash: await this.calculateDataHash(companyData)
        };

        await setDoc(doc(this.db, 'companies', companyId), companyDoc);
        return companyDoc;
    }


    // Employee Collection Structure
    async createEmployee(employeeData, companyId) {
        const employeeId = `emp_${Date.now()}`;
        const status = employeeData.status || (employeeData.contractAddress ? 'active' : 'pending');
        const employeeDoc = {
            id: employeeId,
            companyId: companyId || employeeData.companyId || null,
            name: employeeData.name,
            email: employeeData.email,
            walletAddress: employeeData.walletAddress,
            totalShares: employeeData.totalShares || 0,
            vestingSchedule: employeeData.vestingSchedule || [],
            grantDate: employeeData.grantDate || null,
            contractAddress: employeeData.contractAddress || null,
            status: status, // pending, active, terminated, completed
            createdAt: new Date().toISOString(),
            lastUpdated: new Date().toISOString(),
            blockchainHash: employeeData.blockchainHash || null,
            dataIntegrityHash: await this.calculateDataHash({
                id: employeeId,
                companyId: companyId || employeeData.companyId || null,
                name: employeeData.name,
                email: employeeData.email,
                walletAddress: employeeData.walletAddress,
                totalShares: employeeData.totalShares || 0,
                vestingSchedule: employeeData.vestingSchedule || [],
                grantDate: employeeData.grantDate || null,
                contractAddress: employeeData.contractAddress || null,
                status
            })
        };

        await setDoc(doc(this.db, 'employees', employeeId), employeeDoc);
        return employeeDoc;
    }

    // Allow employees to self-register without a company (pending state)
    async createPendingEmployee({ name, email, walletAddress, companyId }) {
        if (!companyId) throw new Error('companyId is required');
        return await this.createEmployee({ name, email, walletAddress, status: 'pending', companyId }, companyId);
    }

    // Transaction Collection Structure
    async logTransaction(transactionData) {
        const transactionId = `tx_${Date.now()}`;
        const transactionDoc = {
            id: transactionId,
            hash: transactionData.hash,
            type: transactionData.type, // deployment, distribution, transfer, etc.
            from: transactionData.from,
            to: transactionData.to,
            amount: transactionData.amount,
            companyId: transactionData.companyId,
            employeeId: transactionData.employeeId,
            blockNumber: transactionData.blockNumber,
            gasUsed: transactionData.gasUsed,
            gasPrice: transactionData.gasPrice,
            status: transactionData.status, // pending, confirmed, failed
            timestamp: new Date().toISOString(),
            description: transactionData.description,
            dataIntegrityHash: await this.calculateDataHash(transactionData)
        };

        await addDoc(collection(this.db, 'transactions'), transactionDoc);
        return transactionDoc;
    }

    // Data Integrity Verification
    async calculateDataHash(data) {
        const crypto = (typeof window !== 'undefined') ? window.CryptoJS : null;
        if (!crypto || !crypto.SHA256) {
            throw new Error('CryptoJS not loaded');
        }
        // Exclude volatile/meta fields to avoid false positives
        const EXCLUDE_KEYS = new Set(['dataIntegrityHash', 'lastUpdated', 'createdAt', '__meta', '__id']);
        const sanitize = (obj) => {
            const out = {};
            Object.keys(obj || {}).sort().forEach((k) => {
                if (EXCLUDE_KEYS.has(k)) return;
                out[k] = obj[k];
            });
            return out;
        };
        const sanitized = sanitize(data);
        const dataString = JSON.stringify(sanitized);
        return crypto.SHA256(dataString).toString();
    }

    async verifyDataIntegrity(collectionName, docId) {
        const docRef = doc(this.db, collectionName, docId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
            return { isValid: false, reason: 'Document not found' };
        }

        const data = docSnap.data();
        const currentHash = data.dataIntegrityHash;
        const calculatedHash = await this.calculateDataHash(data);

        return {
            isValid: currentHash === calculatedHash,
            currentHash,
            calculatedHash,
            data
        };
    }

    // Company-wise data retrieval
    async getCompanyEmployees(companyId) {
        const q = query(
            collection(this.db, 'employees'),
            where('companyId', '==', companyId)
        );
        
        const querySnapshot = await getDocs(q);
        const items = querySnapshot.docs.map(doc => doc.data());
        return items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    async getCompanyTransactions(companyId) {
        const q = query(
            collection(this.db, 'transactions'),
            where('companyId', '==', companyId)
        );
        
        const querySnapshot = await getDocs(q);
        const items = querySnapshot.docs.map(doc => doc.data());
        return items.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    }

    // Single document getters
    async getCompany(companyId) {
        const ref = doc(this.db, 'companies', companyId);
        const snap = await getDoc(ref);
        return snap.exists() ? snap.data() : null;
    }


    async getEmployee(employeeId) {
        const ref = doc(this.db, 'employees', employeeId);
        const snap = await getDoc(ref);
        return snap.exists() ? snap.data() : null;
    }

    // Alias for getEmployee
    async getEmployeeById(employeeId) {
        return await this.getEmployee(employeeId);
    }

    // Delete employee document
    async deleteEmployee(employeeId) {
        const ref = doc(this.db, 'employees', employeeId);
        await deleteDoc(ref);
        return true;
    }

    async getEmployeeTransactions(employeeId) {
        const q = query(
            collection(this.db, 'transactions'),
            where('employeeId', '==', employeeId)
        );
        
        const querySnapshot = await getDocs(q);
        const items = querySnapshot.docs.map(doc => doc.data());
        return items.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    }

    // Update functions with integrity verification
    async updateEmployee(employeeId, updateData) {
        const docRef = doc(this.db, 'employees', employeeId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
            throw new Error('Employee not found');
        }

        const currentData = docSnap.data();
        const updatedData = {
            ...currentData,
            ...updateData,
            lastUpdated: new Date().toISOString(),
            dataIntegrityHash: await this.calculateDataHash({
                ...currentData,
                ...updateData
            })
        };

        await updateDoc(docRef, updatedData);
        return updatedData;
    }

    async updateCompany(companyId, updateData) {
        const docRef = doc(this.db, 'companies', companyId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
            throw new Error('Company not found');
        }

        const currentData = docSnap.data();
        const updatedData = {
            ...currentData,
            ...updateData,
            lastUpdated: new Date().toISOString(),
            dataIntegrityHash: await this.calculateDataHash({
                ...currentData,
                ...updateData
            })
        };

        await updateDoc(docRef, updatedData);
        return updatedData;
    }

    // Get company by wallet address
    async getCompanyByWallet(walletAddress) {
        try {
            const q = query(
                collection(this.db, 'companies'),
                where('walletAddress', '==', walletAddress),
                where('isActive', '==', true)
            );
            
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                return querySnapshot.docs[0].data();
            }
            return null;
        } catch (error) {
            console.error('Failed to get company by wallet:', error);
            throw error;
        }
    }

    // Get employee by wallet address
    async getEmployeeByWallet(walletAddress) {
        try {
            const qAny = query(
                collection(this.db, 'employees'),
                where('walletAddress', '==', walletAddress)
            );
            const querySnapshot = await getDocs(qAny);
            if (!querySnapshot.empty) {
                const items = querySnapshot.docs.map(doc => doc.data());
                items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
                return items[0];
            }
            return null;
        } catch (error) {
            console.error('Failed to get employee by wallet:', error);
            throw error;
        }
    }

    // Get all companies
    async getAllCompanies() {
        try {
            const q = query(
                collection(this.db, 'companies'),
                where('isActive', '==', true)
            );
            
            const querySnapshot = await getDocs(q);
            const items = querySnapshot.docs.map(doc => doc.data());
            return items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        } catch (error) {
            console.error('Failed to get all companies:', error);
            throw error;
        }
    }

    // Get all employees
    async getAllEmployees() {
        try {
            const q = query(
                collection(this.db, 'employees'),
                where('status', '==', 'active')
            );
            
            const querySnapshot = await getDocs(q);
            const items = querySnapshot.docs.map(doc => doc.data());
            return items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        } catch (error) {
            console.error('Failed to get all employees:', error);
            throw error;
        }
    }

    // Get all transactions
    async getAllTransactions() {
        try {
            const q = query(
                collection(this.db, 'transactions')
            );
            
            const querySnapshot = await getDocs(q);
            const items = querySnapshot.docs.map(doc => doc.data());
            return items.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
        } catch (error) {
            console.error('Failed to get all transactions:', error);
            throw error;
        }
    }

    // Blockchain verification
    async verifyBlockchainTransaction(txHash) {
        // This will be implemented with Web3.js to verify on-chain
        // For now, return mock verification
        return {
            isValid: true,
            blockNumber: 12345678,
            confirmations: 12,
            gasUsed: 21000
        };
    }

    // Tamper detection
    async detectTampering(collectionName, docId) {
        const verification = await this.verifyDataIntegrity(collectionName, docId);
        
        if (!verification.isValid) {
            // Log tampering attempt
            await this.logTransaction({
                hash: `tamper_${Date.now()}`,
                type: 'tamper_detection',
                from: 'system',
                to: 'system',
                amount: 0,
                companyId: null,
                employeeId: null,
                blockNumber: 0,
                gasUsed: 0,
                gasPrice: 0,
                status: 'confirmed',
                description: `Data tampering detected in ${collectionName}/${docId}`
            });
        }

        return verification;
    }
}

// Export for use in other files
window.ESOPDatabase = ESOPDatabase;
