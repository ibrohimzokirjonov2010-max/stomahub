/** Savat va buyurtma sahifalarida bir xil son: "3 xil, 5 dona" (qatorlar va jami dona). */
export function cartCounts(items = []) {
  const lines = items.length
  const units = items.reduce((s, it) => s + (Number(it.qty) || 0), 0)
  return { lines, units }
}

export function cartCountLabel(items = []) {
  const { lines, units } = cartCounts(items)
  if (!lines) return '0 dona'
  return lines === units ? `${units} dona` : `${lines} xil, ${units} dona`
}
