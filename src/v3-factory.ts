import { UniswapV3WrapperCreated } from "../generated/UniswapV3WrapperFactory/UniswapV3WrapperFactory"
import { Wrapper as WrapperTemplate } from "../generated/templates"
import { WrapperFactory, Wrapper } from "../generated/schema"
import { BigInt } from "@graphprotocol/graph-ts"

const ZERO_BI = BigInt.fromI32(0)
const ONE_BI = BigInt.fromI32(1)

export function handleUniswapV3WrapperCreated(event: UniswapV3WrapperCreated): void {
  let factory = WrapperFactory.load(event.address)
  if (factory == null) {
    factory = new WrapperFactory(event.address)
    factory.type = "V3"
    factory.wrapperCount = ZERO_BI
  }
  factory.wrapperCount = factory.wrapperCount.plus(ONE_BI)
  factory.save()

  let wrapper = new Wrapper(event.params.uniswapV3Wrapper)
  wrapper.factory = factory.id
  wrapper.type = "V3"
  wrapper.fixedRateOracle = event.params.fixedRateOracle
  wrapper.oracle = event.params.oracle
  wrapper.unitOfAccount = event.params.unitOfAccount
  wrapper.poolAddress = event.params.poolAddress
  wrapper.createdAtBlock = event.block.number
  wrapper.createdAtTimestamp = event.block.timestamp
  wrapper.createdAtTx = event.transaction.hash
  wrapper.save()

  WrapperTemplate.create(event.params.uniswapV3Wrapper)
}
