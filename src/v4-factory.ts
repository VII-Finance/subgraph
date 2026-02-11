import { UniswapV4WrapperCreated } from "../generated/UniswapV4WrapperFactory/UniswapV4WrapperFactory"
import { Wrapper as WrapperTemplate } from "../generated/templates"
import { WrapperFactory, Wrapper } from "../generated/schema"
import { BigInt } from "@graphprotocol/graph-ts"

const ZERO_BI = BigInt.fromI32(0)
const ONE_BI = BigInt.fromI32(1)

export function handleUniswapV4WrapperCreated(event: UniswapV4WrapperCreated): void {
  let factory = WrapperFactory.load(event.address)
  if (factory == null) {
    factory = new WrapperFactory(event.address)
    factory.type = "V4"
    factory.wrapperCount = ZERO_BI
  }
  factory.wrapperCount = factory.wrapperCount.plus(ONE_BI)
  factory.save()

  let wrapper = new Wrapper(event.params.uniswapV4Wrapper)
  wrapper.factory = factory.id
  wrapper.type = "V4"
  wrapper.fixedRateOracle = event.params.fixedRateOracle
  wrapper.oracle = event.params.oracle
  wrapper.unitOfAccount = event.params.unitOfAccount
  wrapper.poolId = event.params.poolId
  wrapper.currency0 = event.params.poolKey.currency0
  wrapper.currency1 = event.params.poolKey.currency1
  wrapper.fee = event.params.poolKey.fee
  wrapper.tickSpacing = event.params.poolKey.tickSpacing
  wrapper.hooks = event.params.poolKey.hooks
  wrapper.createdAtBlock = event.block.number
  wrapper.createdAtTimestamp = event.block.timestamp
  wrapper.createdAtTx = event.transaction.hash
  wrapper.save()

  WrapperTemplate.create(event.params.uniswapV4Wrapper)
}
