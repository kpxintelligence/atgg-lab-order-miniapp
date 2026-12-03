import priceHoldConfig from '../data/priceHoldConfig.json';

const heldCodeSet = new Set<string>(priceHoldConfig.heldCodes);

export const PRICE_HOLD_BADGE = priceHoldConfig.badgeLabel;
export const PRICE_HOLD_NOTICE = priceHoldConfig.notice;
export const PRICE_HOLD_CODES: readonly string[] = priceHoldConfig.heldCodes;

export function isPriceHeld(code: string): boolean {
  return heldCodeSet.has(code);
}
