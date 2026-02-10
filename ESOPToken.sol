// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
// ReentrancyGuard moved in OZ v5 to utils/
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title ESOPToken
 * @dev ERC20 token for Employee Stock Ownership Plan
 * @notice This contract manages the company's ESOP tokens
 */
contract ESOPToken is ERC20, Ownable, ReentrancyGuard {
    // Token details
    string private _tokenName;
    string private _tokenSymbol;
    uint8 private _decimals;
    
    // Company information
    string public companyName;
    address public companyWallet;
    uint256 public totalCompanyShares;
    
    // Vesting management
    struct VestingSchedule {
        address beneficiary;
        uint256 totalAmount;
        uint256 releasedAmount;
        uint256 startTime;
        uint256 duration;
        bool isActive;
    }
    
    mapping(address => VestingSchedule) public vestingSchedules;
    mapping(address => bool) public isEmployee;
    
    // Events
    event EmployeeAdded(address indexed employee, uint256 totalShares, uint256 vestingDuration);
    event TokensVested(address indexed employee, uint256 amount, uint256 timestamp);
    event VestingScheduleUpdated(address indexed employee, uint256 newDuration);
    event EmployeeRemoved(address indexed employee);
    
    // Modifiers
    modifier onlyEmployee() {
        require(isEmployee[msg.sender], "Not an authorized employee");
        _;
    }
    
    modifier validAddress(address _address) {
        require(_address != address(0), "Invalid address");
        _;
    }
    
    constructor(
        string memory name,
        string memory symbol,
        uint8 decimals_,
        string memory _companyName,
        address _companyWallet,
        uint256 _totalShares
    ) ERC20(name, symbol) Ownable(_companyWallet) {
        _tokenName = name;
        _tokenSymbol = symbol;
        _decimals = decimals_;
        companyName = _companyName;
        companyWallet = _companyWallet;
        totalCompanyShares = _totalShares;
        
        // Mint all tokens to company wallet
        _mint(_companyWallet, _totalShares * 10**_decimals);
    }
    
    /**
     * @dev Add employee with vesting schedule
     * @param employee Employee wallet address
     * @param totalAmount Total tokens to be vested
     * @param vestingDuration Duration in seconds for vesting
     */
    function addEmployee(
        address employee,
        uint256 totalAmount,
        uint256 vestingDuration
    ) external onlyOwner validAddress(employee) {
        require(!isEmployee[employee], "Employee already exists");
        require(totalAmount > 0, "Amount must be greater than 0");
        require(vestingDuration > 0, "Vesting duration must be greater than 0");
        require(totalAmount <= balanceOf(owner()), "Insufficient tokens in company wallet");
        
        // Transfer tokens from company to contract for vesting
        _transfer(owner(), address(this), totalAmount);
        
        // Create vesting schedule
        vestingSchedules[employee] = VestingSchedule({
            beneficiary: employee,
            totalAmount: totalAmount,
            releasedAmount: 0,
            startTime: block.timestamp,
            duration: vestingDuration,
            isActive: true
        });
        
        isEmployee[employee] = true;
        
        emit EmployeeAdded(employee, totalAmount, vestingDuration);
    }
    
    /**
     * @dev Release vested tokens to employee
     * @param employee Employee wallet address
     */
    function releaseVestedTokens(address employee) external nonReentrant {
        require(isEmployee[employee], "Not an authorized employee");
        require(vestingSchedules[employee].isActive, "Vesting schedule not active");
        
        VestingSchedule storage schedule = vestingSchedules[employee];
        uint256 releasableAmount = getReleasableAmount(employee);
        
        require(releasableAmount > 0, "No tokens available for release");
        
        schedule.releasedAmount += releasableAmount;
        
        // Transfer tokens to employee
        _transfer(address(this), employee, releasableAmount);
        
        emit TokensVested(employee, releasableAmount, block.timestamp);
    }
    
    /**
     * @dev Calculate releasable amount for an employee
     * @param employee Employee wallet address
     * @return Amount of tokens that can be released
     */
    function getReleasableAmount(address employee) public view returns (uint256) {
        VestingSchedule memory schedule = vestingSchedules[employee];
        
        if (!schedule.isActive) {
            return 0;
        }
        
        uint256 elapsedTime = block.timestamp - schedule.startTime;
        uint256 totalVested = (schedule.totalAmount * elapsedTime) / schedule.duration;
        
        if (totalVested > schedule.totalAmount) {
            totalVested = schedule.totalAmount;
        }
        
        return totalVested - schedule.releasedAmount;
    }
    
    /**
     * @dev Get total vested amount for an employee
     * @param employee Employee wallet address
     * @return Total amount vested so far
     */
    function getTotalVestedAmount(address employee) public view returns (uint256) {
        VestingSchedule memory schedule = vestingSchedules[employee];
        
        if (!schedule.isActive) {
            return schedule.releasedAmount;
        }
        
        uint256 elapsedTime = block.timestamp - schedule.startTime;
        uint256 totalVested = (schedule.totalAmount * elapsedTime) / schedule.duration;
        
        if (totalVested > schedule.totalAmount) {
            totalVested = schedule.totalAmount;
        }
        
        return totalVested;
    }
    
    /**
     * @dev Update vesting schedule for an employee
     * @param employee Employee wallet address
     * @param newDuration New vesting duration in seconds
     */
    function updateVestingSchedule(address employee, uint256 newDuration) external onlyOwner {
        require(isEmployee[employee], "Employee does not exist");
        require(newDuration > 0, "Invalid duration");
        
        vestingSchedules[employee].duration = newDuration;
        
        emit VestingScheduleUpdated(employee, newDuration);
    }
    
    /**
     * @dev Remove employee and return remaining tokens to company
     * @param employee Employee wallet address
     */
    function removeEmployee(address employee) external onlyOwner {
        require(isEmployee[employee], "Employee does not exist");
        
        VestingSchedule storage schedule = vestingSchedules[employee];
        uint256 remainingAmount = schedule.totalAmount - schedule.releasedAmount;
        
        if (remainingAmount > 0) {
            _transfer(address(this), owner(), remainingAmount);
        }
        
        schedule.isActive = false;
        isEmployee[employee] = false;
        
        emit EmployeeRemoved(employee);
    }
    
    /**
     * @dev Get employee vesting information
     * @param employee Employee wallet address
     * @return Vesting schedule details
     */
    function getEmployeeVestingInfo(address employee) external view returns (
        uint256 totalAmount,
        uint256 releasedAmount,
        uint256 releasableAmount,
        uint256 startTime,
        uint256 duration,
        bool isActive
    ) {
        VestingSchedule memory schedule = vestingSchedules[employee];
        return (
            schedule.totalAmount,
            schedule.releasedAmount,
            getReleasableAmount(employee),
            schedule.startTime,
            schedule.duration,
            schedule.isActive
        );
    }
    
    /**
     * @dev Override decimals function
     */
    function decimals() public view virtual override returns (uint8) {
        return _decimals;
    }
    
    /**
     * @dev Get company statistics
     * @return Total shares, distributed shares, remaining shares
     */
    function getCompanyStats() external view returns (
        uint256 totalShares,
        uint256 distributedShares,
        uint256 remainingShares
    ) {
        totalShares = totalCompanyShares * 10**_decimals;
        distributedShares = totalShares - balanceOf(owner()) - balanceOf(address(this));
        remainingShares = balanceOf(owner()) + balanceOf(address(this));
    }
}
