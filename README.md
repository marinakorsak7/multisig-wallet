# MultiSigWallet — N-of-M Multi-Signature Wallet

## Overview

This project implements a **N-of-M multi-signature wallet** in Solidity.
The wallet securely holds Ether and requires approval from multiple owners before executing any transaction.

Multi-signature wallets are a fundamental security primitive in blockchain systems and are widely used in:
- DAO treasuries,
- protocol governance,
- shared custody of digital assets,
- protection against private key compromise.

This implementation demonstrates best practices for smart contract development, testing, and deployment using Hardhat.

---

## Contract Design

### Owners and Confirmation Threshold

The wallet is controlled by a fixed set of owners defined at deployment time.

- `owners` — list of wallet owners
- `isOwner` — mapping for constant-time owner checks
- `required` — minimum number of confirmations required to execute a transaction

Initialization rules:
- at least one owner is required
- `required > 0`
- `required ≤ owners.length`
- owner addresses must be unique and non-zero

---

### Transaction Structure

Each transaction is represented by:
- `to` — recipient address
- `value` — amount of Ether (wei)
- `data` — calldata for contract calls
- `executed` — execution status
- `numConfirmations` — number of approvals

Confirmations are tracked per transaction and per owner to prevent duplicates.

---

## Core Functionality

### Receiving Ether
The wallet can receive Ether directly via the `receive()` function.
Each deposit emits a `Deposit` event.

### Submitting Transactions
Only owners can submit transactions.
Each submission emits a `SubmitTransaction` event.

### Confirming Transactions
Owners may confirm a transaction once.
Duplicate confirmations are rejected.

### Revoking Confirmations
Owners may revoke their confirmations before execution.

### Executing Transactions
A transaction is executable only when the confirmation threshold is met.
Execution follows the checks-effects-interactions pattern.

---

## Deployment

Install dependencies:

```bash
npm install
```

Start local Hardhat node:

```bash
npx hardhat node
```

Deploy contract:

```bash
npx hardhat run scripts/deployMultiSig.ts --network localhost
```

---

## Testing

Tests are written using Hardhat, ethers.js, and chai.

Covered cases:
- Deployment and initialization
- Transaction submission
- Confirmations and revocations
- Execution after required confirmations
- Unauthorized access attempts
- Invalid transaction indices

Run tests:

```bash
npx hardhat test
```

---

## Security Considerations

- Access control is enforced via owner-only modifiers
- Duplicate confirmations are prevented
- Transactions cannot be executed more than once
- External calls are protected using checks-effects-interactions pattern

Limitations:
- Owners cannot be changed after deployment
- No built-in token abstractions (ERC20 via calldata only)

---

## Role of Multi-Signature Wallets

Multi-signature wallets enhance security by eliminating single points of failure.
They are commonly used in DAOs, protocol treasuries, and shared custody systems.

---

## Conclusion

This project demonstrates a secure and well-tested multi-signature wallet
implementation suitable for educational and experimental purposes.
