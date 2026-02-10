// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./ESOPToken.sol";

/**
 * @title ESOPFactory
 * @dev Factory contract for creating ESOP token contracts
 * @notice This contract manages the creation of ESOP tokens for different companies
 */
contract ESOPFactory {
    // Company information
    struct Company {
        string name;
        address wallet;
        address tokenContract;
        uint256 createdAt;
        bool isActive;
    }
    
    // Mapping of company addresses to company data
    mapping(address => Company) public companies;
    
    // Array of all company addresses
    address[] public companyAddresses;
    
    // Events
    event CompanyRegistered(address indexed companyWallet, string companyName, address tokenContract);
    event CompanyDeactivated(address indexed companyWallet);
    
    // Modifiers
    modifier onlyRegisteredCompany() {
        require(companies[msg.sender].isActive, "Company not registered");
        _;
    }
    
    modifier companyNotExists(address companyWallet) {
        require(!companies[companyWallet].isActive, "Company already exists");
        _;
    }
    
    /**
     * @dev Register a new company and deploy ESOP token
     * @param companyName Name of the company
     * @param tokenName Name of the ESOP token
     * @param tokenSymbol Symbol of the ESOP token
     * @param totalShares Total number of shares to be created
     * @param decimals Number of decimals for the token
     */
    function registerCompany(
        string memory companyName,
        string memory tokenName,
        string memory tokenSymbol,
        uint256 totalShares,
        uint8 decimals
    ) external companyNotExists(msg.sender) returns (address) {
        require(bytes(companyName).length > 0, "Company name cannot be empty");
        require(bytes(tokenName).length > 0, "Token name cannot be empty");
        require(bytes(tokenSymbol).length > 0, "Token symbol cannot be empty");
        require(totalShares > 0, "Total shares must be greater than 0");
        require(decimals <= 18, "Decimals cannot exceed 18");
        
        // Deploy new ESOP token contract
        ESOPToken newToken = new ESOPToken(
            tokenName,
            tokenSymbol,
            decimals,
            companyName,
            msg.sender,
            totalShares
        );
        
        // Register company
        companies[msg.sender] = Company({
            name: companyName,
            wallet: msg.sender,
            tokenContract: address(newToken),
            createdAt: block.timestamp,
            isActive: true
        });
        
        companyAddresses.push(msg.sender);
        
        emit CompanyRegistered(msg.sender, companyName, address(newToken));
        
        return address(newToken);
    }
    
    /**
     * @dev Get company information
     * @param companyWallet Company wallet address
     * @return Company details
     */
    function getCompanyInfo(address companyWallet) external view returns (
        string memory name,
        address wallet,
        address tokenContract,
        uint256 createdAt,
        bool isActive
    ) {
        Company memory company = companies[companyWallet];
        return (
            company.name,
            company.wallet,
            company.tokenContract,
            company.createdAt,
            company.isActive
        );
    }
    
    /**
     * @dev Get all registered companies
     * @return Array of company wallet addresses
     */
    function getAllCompanies() external view returns (address[] memory) {
        return companyAddresses;
    }
    
    /**
     * @dev Get active companies count
     * @return Number of active companies
     */
    function getActiveCompaniesCount() external view returns (uint256) {
        uint256 count = 0;
        for (uint256 i = 0; i < companyAddresses.length; i++) {
            if (companies[companyAddresses[i]].isActive) {
                count++;
            }
        }
        return count;
    }
    
    /**
     * @dev Deactivate a company
     * @param companyWallet Company wallet address to deactivate
     */
    function deactivateCompany(address companyWallet) external {
        require(companies[companyWallet].isActive, "Company not active");
        require(
            companies[companyWallet].wallet == msg.sender || 
            msg.sender == address(this),
            "Not authorized to deactivate"
        );
        
        companies[companyWallet].isActive = false;
        
        emit CompanyDeactivated(companyWallet);
    }
    
    /**
     * @dev Check if company is registered
     * @param companyWallet Company wallet address
     * @return True if company is registered and active
     */
    function isCompanyRegistered(address companyWallet) external view returns (bool) {
        return companies[companyWallet].isActive;
    }
    
    /**
     * @dev Get company token contract address
     * @param companyWallet Company wallet address
     * @return Token contract address
     */
    function getCompanyTokenContract(address companyWallet) external view returns (address) {
        require(companies[companyWallet].isActive, "Company not registered");
        return companies[companyWallet].tokenContract;
    }
}
