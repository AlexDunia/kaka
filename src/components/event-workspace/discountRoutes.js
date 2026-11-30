const screens = ['create-discount', 'edit-discount', 'discount']

export const isDiscountWorkspace = (view, query = {}) =>
  view === 'promo' ||
  (view === 'share' && (query.tab === 'discounts' || screens.includes(query.screen)))

export const discountDestination = (destination, fromPromote) =>
  fromPromote ? { ...destination, view: 'share', tab: 'discounts' } : destination
