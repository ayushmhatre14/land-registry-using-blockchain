# LandChain — Blockchain Land Registry

An educational full-stack blockchain mini-project that prevents **duplicate land sales** and **deed record tampering**. Each land plot has one tamper-proof on-chain record tracking its current owner, status, document Keccak-256 hash, and full chronological ownership history. Once a plot is sold, the smart contract rejects any further sale attempt by the previous owner.

> **Educational Demo Notice:** This project uses synthetic names, addresses, and survey numbers. Personal data is never stored on-chain—only plot IDs, survey numbers, area, wallet addresses, status, declared prices, timestamps, and Keccak-256 document hashes.

---

## Architecture

```text
+-------------------------------------------------------------------+
|                     React + Vite + Tailwind UI                    |
|  Public Explorer (/plot/:id)  |  Citizen Portal  |  Registrar UI  |
+----------------------------------+--------------------------------+
                                   | HTTP / JSON + Multipart Upload
                                   v
+-------------------------------------------------------------------+
|                   Node.js + Express REST API                      |
|  JWT Auth · Multer Deed Hashing (keccak256) · QR Generator        |
|  Custodial Demo Wallet Signer (ethers v6) · Revert Reason Parser  |
+------------------+---------------------------------+--------------+
                   | Mongoose ODM                    | JSON-RPC (ethers v6)
                   v                                 v
+----------------------------------+   +----------------------------+
|            MongoDB               |   |   Hardhat Local Node       |
|  Users (demo custodial wallets)  |   |   LandRegistry.sol (^0.8)  |
|  PlotMeta · ActivityLog          |   |   Plots · TransferRequests |
|  BlockedAttempt                  |   |   OwnershipRecord[] History|
+----------------------------------+   +----------------------------+
```

---

## Project Structure

```text
landchain/
  contracts/       Hardhat + Solidity ^0.8.20 smart contract & tests
  backend/         Express API, Mongoose models, seed script, api.http
  frontend/        React (Vite) + Tailwind CSS + Recharts + QR UI
  sample-deeds/    Generated synthetic deed files for hash match/mismatch demo
  README.md
```

---

## Prerequisites

- **Node.js** v18+ (tested on Node v26) and **npm**
- **MongoDB** running locally on port `27017` (or a valid `MONGODB_URI`)
- **MetaMask** browser extension (for signing transactions directly in the UI)

---

## Step-by-Step Setup

### 1. Start MongoDB
Ensure your local MongoDB service is running on `127.0.0.1:27017`.

### 2. Install Dependencies
Open terminals in each workspace folder:

```bash
# Contracts
cd landchain/contracts
npm install

# Backend
cd ../backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Configure Environment Variables
Copy the example environment files and adjust values for your local environment (do not commit `.env` files):

```bash
# In landchain/backend/
cp .env.example .env

# In landchain/frontend/
cp .env.example .env
```

### 4. Start Hardhat Local Blockchain Node (Terminal 1)
```bash
cd landchain/contracts
npx hardhat node
```
Keep this terminal running. Note the first account (`Account #0`) shown by Hardhat is the Registrar / contract deployer.

### 5. Deploy Contract & Seed Demo Data (Terminal 2)
```bash
cd landchain/contracts
npx hardhat run scripts/deploy.js --network localhost
```
This writes the deployed contract address and ABI directly to `landchain/backend/src/config/contract.json`.

Now seed MongoDB and the local blockchain with 1 registrar, 3 citizens, 5 sample plots, 2 historical transfers, 1 pending transfer, 1 disputed plot, and 1 blocked duplicate-sale attempt:

```bash
cd ../backend
npm run seed
```

### 6. Start the Express Backend (Terminal 2)
```bash
cd landchain/backend
npm run dev
```
The API listens on `http://localhost:5000`.

### 7. Start the React Frontend (Terminal 3)
```bash
cd landchain/frontend
npm run dev
```
Open `http://localhost:5173` in your browser.

### 8. Configure MetaMask for Hardhat Localhost
1. Click **Sign in with MetaMask** or **Add Hardhat Network (31337)** on `/login` (or add manually: RPC URL `http://127.0.0.1:8545`, Chain ID `31337`, Currency `ETH`).
2. To act as the seeded accounts in MetaMask, import the local Hardhat test accounts (`Account #0` for Registrar, `Account #1` for Mr. Patil, `Account #2` for Ravi, `Account #3` for Priya) printed in Terminal 1 when `npx hardhat node` starts, or connect any fresh MetaMask wallet on `/register`.

---

## Environment Variables

### Backend (`landchain/backend/.env`)

| Variable | Purpose | Example / Default |
|---|---|---|
| `PORT` | Express HTTP server port | `5000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/landchain` |
| `JWT_SECRET` | Signing secret for JWT session tokens | Set a strong random string locally |
| `JWT_EXPIRES_IN` | JWT token lifetime | `7d` |
| `RPC_URL` | Ethereum JSON-RPC endpoint (Hardhat node) | `http://127.0.0.1:8545` |
| `REGISTRAR_PRIVATE_KEY` | Private key of Account #0 (deployer/registrar) | Set local Hardhat Account #0 key in `.env` |
| `FRONTEND_URL` | Allowed CORS origin & base URL embedded in QR codes | `http://localhost:5173` |
| `MAX_UPLOAD_MB` | Max deed upload size in megabytes | `5` |
| `FAUCET_FUND_ETH` | Test ETH sent from registrar to newly registered citizens | `0.5` |

### Frontend (`landchain/frontend/.env`)

| Variable | Purpose | Example / Default |
|---|---|---|
| `VITE_API_URL` | Backend API base URL (optional; Vite also proxies `/api`) | `http://localhost:5000/api` |

---

## API Reference

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/register` | Public | Register a new citizen and fund a demo wallet |
| `POST` | `/api/auth/login` | Public | Authenticate with email/password and receive JWT |
| `GET` | `/api/auth/nonce` | Public | Request MetaMask sign-in challenge message |
| `POST` | `/api/auth/metamask` | Public | Verify MetaMask signature & sign in / onboard |
| `GET` | `/api/auth/resolve` | Authenticated | Resolve email or `0x` address to wallet details |
| `GET` | `/api/contract-info` | Public | Deployed `LandRegistry` address, ABI, and chainId |
| `GET` | `/api/transactions/:hash` | Public | Live receipt & decoded contract event logs |
| `GET` | `/api/plots/:id/certificate.pdf` | Public | Downloadable PDF title extract with embedded QR |
| `POST` | `/api/plots/sync-register` | Registrar | Sync MetaMask `registerPlot` tx to MongoDB |
| `POST` | `/api/plots/:id/sync-transfer` | Citizen | Sync MetaMask `proposeTransfer` tx to MongoDB |
| `POST` | `/api/plots/:id/blocked-attempt` | Citizen | Log client-side contract revert attempt |
| `POST` | `/api/plots/:id/sync-admin` | Registrar | Sync MetaMask approve/reject/dispute tx |
| `POST` | `/api/plots/:id/buyer-decision` | Citizen | Buyer accepts or declines an incoming offer |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile |
| `GET` | `/api/public/stats` | Public | Live plot, transfer, and blocked-attempt counts |
| `GET` | `/api/plots` | Public | List/search plots (`?q=`, `surveyNumber`, `location`, `owner`) |
| `GET` | `/api/plots/:id` | Public | Plot details, history timeline, pending transfer, QR |
| `POST` | `/api/verify-document` | Public | Hash uploaded deed file and compare with on-chain hash |
| `POST` | `/api/plots` | Registrar | Register new plot + optional deed file hash + QR |
| `POST` | `/api/plots/:id/transfer` | Citizen | Propose transfer; logs `BlockedAttempt` on contract revert |
| `POST` | `/api/plots/:id/approve` | Registrar | Approve pending transfer and advance ownership history |
| `POST` | `/api/plots/:id/reject` | Registrar / Seller | Cancel/reject a pending transfer request |
| `POST` | `/api/plots/:id/dispute` | Registrar | Toggle `Active` / `UnderDispute` status |
| `GET` | `/api/me/plots` | Citizen | Plots currently owned by the logged-in user |
| `GET` | `/api/me/incoming` | Citizen | Pending transfers where logged-in user is the buyer |
| `GET` | `/api/admin/dashboard` | Registrar | Totals, chart series, pending approvals, activity, blocked attempts |

---

## Seeded Demo Accounts

All seeded accounts share the demo password `password123`:

- **Registrar:** `registrar@landchain.gov.demo`
- **Citizen 1 (Mr. Patil):** `patil@example.com`
- **Citizen 2 (Ravi Kulkarni):** `ravi@example.com`
- **Citizen 3 (Priya Nair):** `priya@example.com`

---

## Demo Scenario & Expected Screens

1. **Registrar registers a plot owned by Mr. Patil**
   - Sign in as **Registrar** on `/login`.
   - On `/registrar`, fill **Register New Plot** (e.g., Survey Number `SUR-DEMO-501`, Location, Area, Owner Email `patil@example.com`, and upload `sample-deeds/plot1-original-deed.txt`).
   - *Expected screen:* Toast confirmation, new plot appears in **All Registered Plots**, and total plots stat increments.
2. **Mr. Patil proposes a sale to Ravi**
   - Log out and sign in as **Mr. Patil** (`patil@example.com`).
   - On `/citizen`, click **Propose Transfer** on the plot, enter `ravi@example.com` and a price, review the confirmation step, and submit.
   - *Expected screen:* Plot badge changes to amber **Transfer Pending**; Ravi sees it under **Incoming Transfers** when logged in.
3. **Mr. Patil tries to propose a second sale to Priya while the first is pending**
   - On Mr. Patil's plot card, click **Test Second Sale**, enter `priya@example.com`, and confirm.
   - *Expected screen:* Red alert panel displays *"Blocked: a transfer is already pending for this plot."*
4. **Registrar approves the transfer**
   - Log in as **Registrar** on `/registrar`.
   - Click **Approve** in **Pending Transfer Approvals** and confirm in the modal.
   - *Expected screen:* Ownership moves to **Ravi Kulkarni** and a new step is appended to the plot's timeline.
5. **Mr. Patil tries to sell the same plot again to Priya (Duplicate Sale Attempt)**
   - Log in as **Mr. Patil** on `/citizen`.
   - In **Smart-Contract Duplicate-Sale Guard Test**, select that plot, enter `priya@example.com`, and submit.
   - *Expected screen:* Red alert panel displays *"Blocked: only the current owner can sell this plot. This looks like a duplicate sale attempt."* Switching back to **Registrar** shows the new entry in **Blocked Duplicate & Invalid Sale Attempts**.
6. **Public visitor verifies ownership history and deed authenticity**
   - Open `/plot/1` (no login required).
   - *Expected screen:* Status badge, current owner, QR code, and vertical **Ownership History Timeline**.
   - Drop `sample-deeds/plot1-original-deed.txt` into **Verify a Land Deed Document** -> green **Authentic Document Match** banner.
   - Drop `sample-deeds/plot1-modified-deed.txt` -> red **Document Hash Mismatch** banner showing the differing hashes.

---

## Limitations

- **Trusted Initial Entry:** The genesis registration of a plot depends entirely on the registrar verifying off-chain paper records before entering them. If inaccurate data is entered at registration, the blockchain preserves that inaccurate baseline.
- **No Physical Boundary or Originality Check:** A smart contract cannot inspect GPS coordinates, physical fences, or whether an uploaded scan was forged prior to initial registration; it only proves whether a file matches the hash recorded at entry time.
- **Mixed Demo Fallback:** The UI signs all transactions directly via **MetaMask**, while legacy/REST endpoints still support seeded local accounts for automated testing (`api.http`).
- **Legal & Regulatory Adoption:** On-chain ownership records have no legal standing without statutory recognition, integration with government revenue/survey departments, and KYC/identity governance.
