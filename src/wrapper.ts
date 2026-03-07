import {
  Transfer,
  Approval,
  OperatorSet,
  TokenIdEnabled
} from "../generated/templates/Wrapper/Wrapper"
import {
  WrapperTokenId,
  Owner,
  Account,
  AccountBalance,
  AccountApproval,
  AccountOperator,
  WrapEvent,
  UnwrapEvent,
  TransferEvent,
  CollateralEvent,
  ApprovalEvent,
  OperatorEvent
} from "../generated/schema"
import { Address, BigInt, Bytes, ByteArray, ethereum } from "@graphprotocol/graph-ts"

const ZERO_BI = BigInt.fromI32(0)
const ONE_BI = BigInt.fromI32(1)
const ZERO_ADDRESS = Address.zero()

function getEventId(event: ethereum.Event): Bytes {
  return event.transaction.hash.concatI32(event.logIndex.toI32())
}

function bigIntToBytes(value: BigInt): Bytes {
  return Bytes.fromByteArray(ByteArray.fromBigInt(value))
}

function getWrapperTokenIdId(wrapper: Bytes, tokenId: BigInt): Bytes {
  return wrapper.concat(bigIntToBytes(tokenId))
}

function getAccountBalanceId(account: Bytes, wrapper: Bytes, tokenId: BigInt): Bytes {
  return account.concat(wrapper).concat(bigIntToBytes(tokenId))
}

function getOrCreateOwner(account: Address): Owner {
  // The address prefix is the top 19 bytes (bottom byte is the sub-account ID)
  let prefix = Bytes.fromUint8Array((account as Bytes).slice(0, 19))
  let owner = Owner.load(prefix)
  if (owner == null) {
    owner = new Owner(prefix)
    owner.save()
  }
  return owner
}

function getOrCreateAccount(address: Address): Account {
  let account = Account.load(address)
  if (account == null) {
    account = new Account(address)
    let owner = getOrCreateOwner(address)
    account.owner = owner.id
    account.subAccountId = (address as Bytes)[19]
    account.save()
  }
  return account
}

export function handleTransfer(event: Transfer): void {
  let wrapperAddress = event.address
  let sender = event.params.sender
  let receiver = event.params.receiver
  let tokenId = event.params.id
  let amount = event.params.amount

  let isMint = sender.equals(ZERO_ADDRESS)
  let isBurn = receiver.equals(ZERO_ADDRESS)

  // Get or create WrapperTokenId
  let wrapperTokenIdId = getWrapperTokenIdId(wrapperAddress, tokenId)
  let wrapperTokenId = WrapperTokenId.load(wrapperTokenIdId)
  if (wrapperTokenId == null) {
    wrapperTokenId = new WrapperTokenId(wrapperTokenIdId)
    wrapperTokenId.wrapper = wrapperAddress
    wrapperTokenId.tokenId = tokenId
    wrapperTokenId.totalSupply = ZERO_BI
    wrapperTokenId.holderCount = ZERO_BI
  }

  // Update total supply
  if (isMint) {
    wrapperTokenId.totalSupply = wrapperTokenId.totalSupply.plus(amount)
  } else if (isBurn) {
    wrapperTokenId.totalSupply = wrapperTokenId.totalSupply.minus(amount)
  }

  // Update sender balance (not a mint)
  if (!isMint) {
    getOrCreateAccount(sender)
    let senderBalanceId = getAccountBalanceId(sender, wrapperAddress, tokenId)
    let senderBalance = AccountBalance.load(senderBalanceId)
    if (senderBalance == null) {
      senderBalance = new AccountBalance(senderBalanceId)
      senderBalance.account = sender
      senderBalance.wrapper = wrapperAddress
      senderBalance.wrapperTokenId = wrapperTokenIdId
      senderBalance.balance = ZERO_BI
      senderBalance.isCollateralEnabled = false
    }
    senderBalance.balance = senderBalance.balance.minus(amount)
    if (senderBalance.balance.equals(ZERO_BI)) {
      wrapperTokenId.holderCount = wrapperTokenId.holderCount.minus(ONE_BI)
    }
    senderBalance.save()
  }

  // Update receiver balance (not a burn)
  if (!isBurn) {
    getOrCreateAccount(receiver)
    let receiverBalanceId = getAccountBalanceId(receiver, wrapperAddress, tokenId)
    let receiverBalance = AccountBalance.load(receiverBalanceId)
    if (receiverBalance == null) {
      receiverBalance = new AccountBalance(receiverBalanceId)
      receiverBalance.account = receiver
      receiverBalance.wrapper = wrapperAddress
      receiverBalance.wrapperTokenId = wrapperTokenIdId
      receiverBalance.balance = ZERO_BI
      receiverBalance.isCollateralEnabled = false
    }
    let wasPreviouslyZero = receiverBalance.balance.equals(ZERO_BI)
    receiverBalance.balance = receiverBalance.balance.plus(amount)
    if (wasPreviouslyZero) {
      wrapperTokenId.holderCount = wrapperTokenId.holderCount.plus(ONE_BI)
    }
    receiverBalance.save()
  }

  wrapperTokenId.save()

  // Create immutable event records
  if (isMint) {
    let wrapEvent = new WrapEvent(getEventId(event))
    wrapEvent.wrapper = wrapperAddress
    wrapEvent.tokenId = tokenId
    wrapEvent.to = receiver
    wrapEvent.amount = amount
    wrapEvent.blockNumber = event.block.number
    wrapEvent.timestamp = event.block.timestamp
    wrapEvent.txHash = event.transaction.hash
    wrapEvent.save()
  } else if (isBurn) {
    let unwrapEvent = new UnwrapEvent(getEventId(event))
    unwrapEvent.wrapper = wrapperAddress
    unwrapEvent.tokenId = tokenId
    unwrapEvent.from = sender
    unwrapEvent.amount = amount
    unwrapEvent.blockNumber = event.block.number
    unwrapEvent.timestamp = event.block.timestamp
    unwrapEvent.txHash = event.transaction.hash
    unwrapEvent.save()
  } else {
    let transferEvent = new TransferEvent(getEventId(event))
    transferEvent.wrapper = wrapperAddress
    transferEvent.tokenId = tokenId
    transferEvent.caller = event.params.caller
    transferEvent.from = sender
    transferEvent.to = receiver
    transferEvent.amount = amount
    transferEvent.blockNumber = event.block.number
    transferEvent.timestamp = event.block.timestamp
    transferEvent.txHash = event.transaction.hash
    transferEvent.save()
  }
}

export function handleApproval(event: Approval): void {
  let wrapperAddress = event.address
  let owner = event.params.owner
  let spender = event.params.spender
  let tokenId = event.params.id
  let amount = event.params.amount

  getOrCreateAccount(owner)

  let id = owner.concat(spender).concat(wrapperAddress).concat(bigIntToBytes(tokenId))
  let approval = AccountApproval.load(id)
  if (approval == null) {
    approval = new AccountApproval(id)
    approval.owner = owner
    approval.spender = spender
    approval.wrapper = wrapperAddress
    approval.tokenId = tokenId
  }
  approval.amount = amount
  approval.save()

  let approvalEvent = new ApprovalEvent(getEventId(event))
  approvalEvent.wrapper = wrapperAddress
  approvalEvent.owner = owner
  approvalEvent.spender = spender
  approvalEvent.tokenId = tokenId
  approvalEvent.amount = amount
  approvalEvent.blockNumber = event.block.number
  approvalEvent.timestamp = event.block.timestamp
  approvalEvent.txHash = event.transaction.hash
  approvalEvent.save()
}

export function handleOperatorSet(event: OperatorSet): void {
  let wrapperAddress = event.address
  let owner = event.params.owner
  let spender = event.params.spender
  let approved = event.params.approved

  getOrCreateAccount(owner)

  let id = owner.concat(spender).concat(wrapperAddress)
  let operator = AccountOperator.load(id)
  if (operator == null) {
    operator = new AccountOperator(id)
    operator.owner = owner
    operator.spender = spender
    operator.wrapper = wrapperAddress
  }
  operator.approved = approved
  operator.save()

  let operatorEvent = new OperatorEvent(getEventId(event))
  operatorEvent.wrapper = wrapperAddress
  operatorEvent.owner = owner
  operatorEvent.spender = spender
  operatorEvent.approved = approved
  operatorEvent.blockNumber = event.block.number
  operatorEvent.timestamp = event.block.timestamp
  operatorEvent.txHash = event.transaction.hash
  operatorEvent.save()
}

export function handleTokenIdEnabled(event: TokenIdEnabled): void {
  let wrapperAddress = event.address
  let owner = event.params.owner
  let tokenId = event.params.tokenId
  let enabled = event.params.enabled

  getOrCreateAccount(owner)

  let balanceId = getAccountBalanceId(owner, wrapperAddress, tokenId)
  let balance = AccountBalance.load(balanceId)
  if (balance == null) {
    let wrapperTokenIdId = getWrapperTokenIdId(wrapperAddress, tokenId)
    let wrapperTokenId = WrapperTokenId.load(wrapperTokenIdId)
    if (wrapperTokenId == null) {
      wrapperTokenId = new WrapperTokenId(wrapperTokenIdId)
      wrapperTokenId.wrapper = wrapperAddress
      wrapperTokenId.tokenId = tokenId
      wrapperTokenId.totalSupply = ZERO_BI
      wrapperTokenId.holderCount = ZERO_BI
      wrapperTokenId.save()
    }

    balance = new AccountBalance(balanceId)
    balance.account = owner
    balance.wrapper = wrapperAddress
    balance.wrapperTokenId = wrapperTokenIdId
    balance.balance = ZERO_BI
    balance.isCollateralEnabled = false
  }
  balance.isCollateralEnabled = enabled
  balance.save()

  let collateralEvent = new CollateralEvent(getEventId(event))
  collateralEvent.wrapper = wrapperAddress
  collateralEvent.owner = owner
  collateralEvent.tokenId = tokenId
  collateralEvent.enabled = enabled
  collateralEvent.blockNumber = event.block.number
  collateralEvent.timestamp = event.block.timestamp
  collateralEvent.txHash = event.transaction.hash
  collateralEvent.save()
}
