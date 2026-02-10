// GCP Cloud Storage Integration for ESOP Management System
// This file handles file uploads and storage

class GCPStorageManager {
    constructor() {
        this.storage = null;
        this.bucket = null;
        this.initializeStorage();
    }

    async initializeStorage() {
        try {
            // Initialize Firebase Storage
            const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js');
            const { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } = await import('https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js');
            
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
            this.storage = getStorage(app);
            this.bucket = "esop-473709.appspot.com";
            
            console.log('GCP Storage initialized successfully');
        } catch (error) {
            console.error('Failed to initialize GCP Storage:', error);
            throw error;
        }
    }

    // Upload company documents
    async uploadCompanyDocument(companyId, file, documentType) {
        try {
            const fileName = `${companyId}/documents/${documentType}_${Date.now()}_${file.name}`;
            const storageRef = ref(this.storage, fileName);
            
            const snapshot = await uploadBytes(storageRef, file);
            const downloadURL = await getDownloadURL(snapshot.ref);
            
            return {
                fileName: fileName,
                downloadURL: downloadURL,
                size: file.size,
                type: file.type,
                uploadedAt: new Date().toISOString()
            };
        } catch (error) {
            console.error('Failed to upload company document:', error);
            throw error;
        }
    }

    // Upload employee documents
    async uploadEmployeeDocument(employeeId, file, documentType) {
        try {
            const fileName = `employees/${employeeId}/documents/${documentType}_${Date.now()}_${file.name}`;
            const storageRef = ref(this.storage, fileName);
            
            const snapshot = await uploadBytes(storageRef, file);
            const downloadURL = await getDownloadURL(snapshot.ref);
            
            return {
                fileName: fileName,
                downloadURL: downloadURL,
                size: file.size,
                type: file.type,
                uploadedAt: new Date().toISOString()
            };
        } catch (error) {
            console.error('Failed to upload employee document:', error);
            throw error;
        }
    }

    // Upload contract files
    async uploadContractFile(companyId, file, contractType) {
        try {
            const fileName = `${companyId}/contracts/${contractType}_${Date.now()}_${file.name}`;
            const storageRef = ref(this.storage, fileName);
            
            const snapshot = await uploadBytes(storageRef, file);
            const downloadURL = await getDownloadURL(snapshot.ref);
            
            return {
                fileName: fileName,
                downloadURL: downloadURL,
                size: file.size,
                type: file.type,
                uploadedAt: new Date().toISOString()
            };
        } catch (error) {
            console.error('Failed to upload contract file:', error);
            throw error;
        }
    }

    // Upload transaction receipts
    async uploadTransactionReceipt(transactionId, file) {
        try {
            const fileName = `transactions/${transactionId}/receipt_${Date.now()}_${file.name}`;
            const storageRef = ref(this.storage, fileName);
            
            const snapshot = await uploadBytes(storageRef, file);
            const downloadURL = await getDownloadURL(snapshot.ref);
            
            return {
                fileName: fileName,
                downloadURL: downloadURL,
                size: file.size,
                type: file.type,
                uploadedAt: new Date().toISOString()
            };
        } catch (error) {
            console.error('Failed to upload transaction receipt:', error);
            throw error;
        }
    }

    // Delete file
    async deleteFile(fileName) {
        try {
            const fileRef = ref(this.storage, fileName);
            await deleteObject(fileRef);
            return true;
        } catch (error) {
            console.error('Failed to delete file:', error);
            throw error;
        }
    }

    // Get file download URL
    async getFileDownloadURL(fileName) {
        try {
            const fileRef = ref(this.storage, fileName);
            const downloadURL = await getDownloadURL(fileRef);
            return downloadURL;
        } catch (error) {
            console.error('Failed to get download URL:', error);
            throw error;
        }
    }

    // Upload multiple files
    async uploadMultipleFiles(companyId, files, fileType) {
        try {
            const uploadPromises = files.map(file => {
                if (fileType === 'company') {
                    return this.uploadCompanyDocument(companyId, file, 'document');
                } else if (fileType === 'employee') {
                    return this.uploadEmployeeDocument(companyId, file, 'document');
                } else if (fileType === 'contract') {
                    return this.uploadContractFile(companyId, file, 'contract');
                }
            });

            const results = await Promise.all(uploadPromises);
            return results;
        } catch (error) {
            console.error('Failed to upload multiple files:', error);
            throw error;
        }
    }

    // Validate file type and size
    validateFile(file, allowedTypes, maxSize) {
        const allowedMimeTypes = allowedTypes || ['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        const maxFileSize = maxSize || 10 * 1024 * 1024; // 10MB default

        if (!allowedMimeTypes.includes(file.type)) {
            throw new Error(`File type ${file.type} is not allowed. Allowed types: ${allowedMimeTypes.join(', ')}`);
        }

        if (file.size > maxFileSize) {
            throw new Error(`File size ${file.size} bytes exceeds maximum allowed size of ${maxFileSize} bytes`);
        }

        return true;
    }

    // Generate file preview
    generateFilePreview(file) {
        return new Promise((resolve, reject) => {
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    resolve({
                        type: 'image',
                        preview: e.target.result,
                        name: file.name,
                        size: file.size
                    });
                };
                reader.onerror = reject;
                reader.readAsDataURL(file);
            } else {
                resolve({
                    type: 'file',
                    preview: this.getFileIcon(file.type),
                    name: file.name,
                    size: file.size
                });
            }
        });
    }

    // Get file icon based on type
    getFileIcon(fileType) {
        const icons = {
            'application/pdf': '📄',
            'application/msword': '📝',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '📝',
            'image/jpeg': '🖼️',
            'image/png': '🖼️',
            'text/plain': '📄'
        };
        return icons[fileType] || '📁';
    }

    // Create file upload UI
    createFileUploadUI(containerId, options = {}) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const {
            multiple = false,
            allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'],
            maxSize = 10 * 1024 * 1024,
            onFileSelect = null,
            onUploadComplete = null,
            onUploadError = null
        } = options;

        container.innerHTML = `
            <div class="file-upload-container">
                <div class="file-upload-area" id="fileUploadArea">
                    <div class="file-upload-icon">📁</div>
                    <div class="file-upload-text">
                        <p>Drag and drop files here or click to browse</p>
                        <p class="file-upload-hint">Allowed types: ${allowedTypes.join(', ')}</p>
                        <p class="file-upload-hint">Max size: ${(maxSize / 1024 / 1024).toFixed(1)}MB</p>
                    </div>
                    <input type="file" id="fileInput" ${multiple ? 'multiple' : ''} accept="${allowedTypes.join(',')}" style="display: none;">
                </div>
                <div class="file-preview-container" id="filePreviewContainer"></div>
                <div class="file-upload-actions" id="fileUploadActions" style="display: none;">
                    <button type="button" class="btn btn-primary" id="uploadFilesBtn">Upload Files</button>
                    <button type="button" class="btn btn-secondary" id="clearFilesBtn">Clear All</button>
                </div>
            </div>
        `;

        const fileInput = container.querySelector('#fileInput');
        const fileUploadArea = container.querySelector('#fileUploadArea');
        const filePreviewContainer = container.querySelector('#filePreviewContainer');
        const uploadFilesBtn = container.querySelector('#uploadFilesBtn');
        const clearFilesBtn = container.querySelector('#clearFilesBtn');

        let selectedFiles = [];

        // File input change handler
        fileInput.addEventListener('change', (e) => {
            handleFileSelection(Array.from(e.target.files));
        });

        // Drag and drop handlers
        fileUploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            fileUploadArea.classList.add('drag-over');
        });

        fileUploadArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            fileUploadArea.classList.remove('drag-over');
        });

        fileUploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            fileUploadArea.classList.remove('drag-over');
            handleFileSelection(Array.from(e.dataTransfer.files));
        });

        // Click to browse
        fileUploadArea.addEventListener('click', () => {
            fileInput.click();
        });

        // Upload files
        uploadFilesBtn.addEventListener('click', async () => {
            try {
                uploadFilesBtn.disabled = true;
                uploadFilesBtn.textContent = 'Uploading...';
                
                const results = await this.uploadMultipleFiles('temp', selectedFiles, 'document');
                
                if (onUploadComplete) {
                    onUploadComplete(results);
                }
                
                clearFiles();
            } catch (error) {
                console.error('Upload failed:', error);
                if (onUploadError) {
                    onUploadError(error);
                }
            } finally {
                uploadFilesBtn.disabled = false;
                uploadFilesBtn.textContent = 'Upload Files';
            }
        });

        // Clear files
        clearFilesBtn.addEventListener('click', clearFiles);

        function handleFileSelection(files) {
            selectedFiles = files.filter(file => {
                try {
                    this.validateFile(file, allowedTypes, maxSize);
                    return true;
                } catch (error) {
                    console.error('Invalid file:', error.message);
                    return false;
                }
            });

            if (selectedFiles.length > 0) {
                displayFilePreviews();
                document.getElementById('fileUploadActions').style.display = 'block';
                
                if (onFileSelect) {
                    onFileSelect(selectedFiles);
                }
            }
        }

        async function displayFilePreviews() {
            filePreviewContainer.innerHTML = '';
            
            for (const file of selectedFiles) {
                const preview = await this.generateFilePreview(file);
                const previewElement = document.createElement('div');
                previewElement.className = 'file-preview-item';
                previewElement.innerHTML = `
                    <div class="file-preview-icon">${preview.preview}</div>
                    <div class="file-preview-info">
                        <div class="file-preview-name">${preview.name}</div>
                        <div class="file-preview-size">${(preview.size / 1024 / 1024).toFixed(2)} MB</div>
                    </div>
                    <button type="button" class="file-preview-remove" onclick="removeFile('${file.name}')">×</button>
                `;
                filePreviewContainer.appendChild(previewElement);
            }
        }

        function clearFiles() {
            selectedFiles = [];
            fileInput.value = '';
            filePreviewContainer.innerHTML = '';
            document.getElementById('fileUploadActions').style.display = 'none';
        }

        // Make functions available globally
        window.removeFile = (fileName) => {
            selectedFiles = selectedFiles.filter(file => file.name !== fileName);
            displayFilePreviews();
            if (selectedFiles.length === 0) {
                document.getElementById('fileUploadActions').style.display = 'none';
            }
        };
    }
}

// Export for use in other files
window.GCPStorageManager = GCPStorageManager;
