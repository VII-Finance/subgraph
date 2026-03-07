//Account balances should take into account subAccounts as well
//just one call for account should give wrapper balances for each subAccount as well
//So each Account balance will also have subAccountId as well 
//the id would be the address without the subAccountId considered

# VII Finance Subgraph

## Overview
Subgraph for indexing VII Finance Uniswap Wrapper contracts (V3 & V4). Deployed via Goldsky.

## Architecture
- **Factories** (static data sources): UniswapV3WrapperFactory, UniswapV4WrapperFactory
- **Wrappers** (template data sources): Dynamically created when factory emits WrapperCreated
- **Events indexed**: ERC6909 Transfer/Approval/OperatorSet + TokenIdEnabled from wrappers

## Event → Entity Logic
- `WrapperCreated` → Create `Wrapper` entity + start template tracking
- `Transfer(sender=0x0)` → Mint (wrap): create `WrapEvent`, increment totalSupply, update receiver balance
- `Transfer(receiver=0x0)` → Burn (unwrap): create `UnwrapEvent`, decrement totalSupply, update sender balance
- `Transfer(both non-zero)` → Transfer: create `TransferEvent`, adjust both balances
- `TokenIdEnabled` → Toggle `isCollateralEnabled` on `AccountBalance`
- `Approval` → Update `AccountApproval` state
- `OperatorSet` → Update `AccountOperator` state

## Entity ID Patterns
- `Wrapper`, `Account`, `WrapperFactory`: contract/user address (Bytes)
- `WrapperTokenId`: wrapper.concat(tokenIdBytes)
- `AccountBalance`: account.concat(wrapper).concat(tokenIdBytes)
- Event records: txHash.concatI32(logIndex)

## Development
```bash
npm install
npm run prepare:unichain   # Generate subgraph.yaml from template
npm run codegen             # Generate TypeScript types
npm run build               # Compile to WASM
npm run deploy:unichain     # Deploy to Goldsky
```

## Adding a New Chain
1. Create `config/{chain}.json` with factory addresses and start blocks
2. Add `prepare:{chain}` and `deploy:{chain}` scripts to package.json
3. Run: prepare → codegen → build → deploy

## Core Contracts Reference
- Factory contracts: `core-contracts/src/uniswap/factory/`
- Wrapper base: `core-contracts/src/ERC721WrapperBase.sol`
- ERC6909 events: `core-contracts/lib/openzeppelin-contracts/contracts/interfaces/IERC6909.sol`
