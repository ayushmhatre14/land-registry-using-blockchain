// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title LandRegistry
 * @notice Educational demo smart contract for preventing duplicate land sales and record tampering.
 * @dev Only stores non-personal plot metadata, wallet addresses, prices, timestamps, and document hashes.
 */
contract LandRegistry {
    enum PlotStatus {
        Active,
        UnderDispute
    }

    struct Plot {
        uint256 id;
        string surveyNumber;
        string location;
        uint256 areaSqFt;
        address owner;
        PlotStatus status;
        bytes32 documentHash;
        uint256 registeredAt;
        bool exists;
    }

    struct TransferRequest {
        uint256 plotId;
        address seller;
        address buyer;
        uint256 price;
        bytes32 documentHash;
        uint256 requestedAt;
        bool pending;
    }

    struct OwnershipRecord {
        address owner;
        uint256 timestamp;
        uint256 price;
        bytes32 documentHash;
    }

    address public immutable registrar;

    uint256 private _plotCounter;
    mapping(uint256 => Plot) private plots;
    mapping(uint256 => TransferRequest) private transferRequests;
    mapping(uint256 => OwnershipRecord[]) private history;
    mapping(bytes32 => uint256) private surveyToPlotId;

    event PlotRegistered(
        uint256 indexed plotId,
        string surveyNumber,
        address indexed owner,
        uint256 areaSqFt,
        bytes32 documentHash,
        uint256 timestamp
    );

    event TransferProposed(
        uint256 indexed plotId,
        address indexed seller,
        address indexed buyer,
        uint256 price,
        bytes32 documentHash,
        uint256 timestamp
    );

    event TransferApproved(
        uint256 indexed plotId,
        address indexed previousOwner,
        address indexed newOwner,
        uint256 price,
        bytes32 documentHash,
        uint256 timestamp
    );

    event TransferRejected(
        uint256 indexed plotId,
        address indexed seller,
        address indexed buyer,
        address rejectedBy,
        uint256 timestamp
    );

    event DisputeStatusChanged(
        uint256 indexed plotId,
        PlotStatus status,
        uint256 timestamp
    );

    modifier onlyRegistrar() {
        require(msg.sender == registrar, "Only registrar allowed");
        _;
    }

    constructor() {
        registrar = msg.sender;
    }

    /**
     * @notice Registers a new land plot. Only callable by the registrar.
     */
    function registerPlot(
        string calldata surveyNumber,
        string calldata location,
        uint256 areaSqFt,
        address owner,
        bytes32 documentHash
    ) external onlyRegistrar returns (uint256) {
        require(bytes(surveyNumber).length > 0, "Survey number required");
        require(bytes(location).length > 0, "Location required");
        require(areaSqFt > 0, "Area must be greater than zero");
        require(owner != address(0), "Invalid owner address");

        bytes32 surveyKey = keccak256(bytes(surveyNumber));
        require(surveyToPlotId[surveyKey] == 0, "Survey number already registered");

        _plotCounter += 1;
        uint256 newPlotId = _plotCounter;

        plots[newPlotId] = Plot({
            id: newPlotId,
            surveyNumber: surveyNumber,
            location: location,
            areaSqFt: areaSqFt,
            owner: owner,
            status: PlotStatus.Active,
            documentHash: documentHash,
            registeredAt: block.timestamp,
            exists: true
        });

        surveyToPlotId[surveyKey] = newPlotId;

        history[newPlotId].push(
            OwnershipRecord({
                owner: owner,
                timestamp: block.timestamp,
                price: 0,
                documentHash: documentHash
            })
        );

        emit PlotRegistered(
            newPlotId,
            surveyNumber,
            owner,
            areaSqFt,
            documentHash,
            block.timestamp
        );

        return newPlotId;
    }

    /**
     * @notice Current owner proposes transferring the plot to a buyer.
     */
    function proposeTransfer(
        uint256 plotId,
        address buyer,
        uint256 price,
        bytes32 documentHash
    ) external {
        Plot storage plot = plots[plotId];
        require(plot.exists, "Plot does not exist");
        require(msg.sender == plot.owner, "Only current owner");
        require(plot.status != PlotStatus.UnderDispute, "Plot is under dispute");
        require(!transferRequests[plotId].pending, "Transfer already pending");
        require(buyer != address(0), "Invalid buyer address");
        require(buyer != plot.owner, "Buyer cannot be current owner");

        transferRequests[plotId] = TransferRequest({
            plotId: plotId,
            seller: msg.sender,
            buyer: buyer,
            price: price,
            documentHash: documentHash,
            requestedAt: block.timestamp,
            pending: true
        });

        emit TransferProposed(
            plotId,
            msg.sender,
            buyer,
            price,
            documentHash,
            block.timestamp
        );
    }

    /**
     * @notice Registrar approves a pending transfer, moving ownership to the buyer.
     */
    function approveTransfer(uint256 plotId) external onlyRegistrar {
        Plot storage plot = plots[plotId];
        require(plot.exists, "Plot does not exist");

        TransferRequest storage req = transferRequests[plotId];
        require(req.pending, "No pending transfer");
        require(plot.status != PlotStatus.UnderDispute, "Plot is under dispute");

        address previousOwner = plot.owner;
        address newOwner = req.buyer;
        uint256 salePrice = req.price;
        bytes32 saleDocHash = req.documentHash;

        plot.owner = newOwner;
        // Preserve existing deed hash when no new deed is attached to the transfer
        if (saleDocHash != bytes32(0)) {
            plot.documentHash = saleDocHash;
        }

        history[plotId].push(
            OwnershipRecord({
                owner: newOwner,
                timestamp: block.timestamp,
                price: salePrice,
                documentHash: saleDocHash
            })
        );

        delete transferRequests[plotId];

        emit TransferApproved(
            plotId,
            previousOwner,
            newOwner,
            salePrice,
            saleDocHash,
            block.timestamp
        );
    }

    /**
     * @notice Registrar or the seller cancels/rejects a pending transfer request.
     */
    function rejectTransfer(uint256 plotId) external {
        Plot storage plot = plots[plotId];
        require(plot.exists, "Plot does not exist");

        TransferRequest storage req = transferRequests[plotId];
        require(req.pending, "No pending transfer");
        require(
            msg.sender == registrar || msg.sender == req.seller,
            "Only registrar or seller allowed"
        );

        address seller = req.seller;
        address buyer = req.buyer;

        delete transferRequests[plotId];

        emit TransferRejected(plotId, seller, buyer, msg.sender, block.timestamp);
    }

    /**
     * @notice Registrar toggles dispute status. Keeps any pending transfer but blocks approval.
     */
    function setDisputeStatus(uint256 plotId, bool underDispute) external onlyRegistrar {
        Plot storage plot = plots[plotId];
        require(plot.exists, "Plot does not exist");

        plot.status = underDispute ? PlotStatus.UnderDispute : PlotStatus.Active;

        emit DisputeStatusChanged(plotId, plot.status, block.timestamp);
    }

    function getPlot(uint256 plotId) external view returns (Plot memory) {
        require(plots[plotId].exists, "Plot does not exist");
        return plots[plotId];
    }

    function getPlotBySurvey(string calldata surveyNumber) external view returns (Plot memory) {
        uint256 plotId = surveyToPlotId[keccak256(bytes(surveyNumber))];
        require(plotId != 0, "Plot does not exist");
        return plots[plotId];
    }

    function getHistory(uint256 plotId) external view returns (OwnershipRecord[] memory) {
        require(plots[plotId].exists, "Plot does not exist");
        return history[plotId];
    }

    function getTransferRequest(uint256 plotId) external view returns (TransferRequest memory) {
        require(plots[plotId].exists, "Plot does not exist");
        return transferRequests[plotId];
    }

    function totalPlots() external view returns (uint256) {
        return _plotCounter;
    }
}
