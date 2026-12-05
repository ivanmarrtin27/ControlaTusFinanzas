/**
 * Verificación manual/CI ligera del reparto porcentual (sin runner de tests).
 * Ejecutar: node scripts/verify-template-splits.mjs
 */

function distributeAmount(total, splits) {
  if (!(total > 0) || splits.length === 0) return []
  const usable = splits.filter((s) => s.percentage > 0 && s.account_id)
  if (usable.length === 0) return []
  const totalPct = usable.reduce((a, s) => a + s.percentage, 0)
  const totalCents = Math.round(total * 100)
  const legs = []
  let allocated = 0
  for (let i = 0; i < usable.length; i++) {
    const split = usable[i]
    const isLast = i === usable.length - 1
    let cents
    if (isLast) cents = totalCents - allocated
    else {
      cents = Math.round((totalCents * split.percentage) / totalPct)
      allocated += cents
    }
    legs.push({ account_id: split.account_id, percentage: split.percentage, amount: cents / 100 })
  }
  return legs.filter((l) => l.amount > 0)
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const legs = distributeAmount(100, [
  { account_id: 'a', percentage: 10 },
  { account_id: 'b', percentage: 50 },
  { account_id: 'c', percentage: 40 },
])
assert(legs.length === 3, 'expected 3 legs')
assert(legs[0].amount === 10, `10% => ${legs[0].amount}`)
assert(legs[1].amount === 50, `50% => ${legs[1].amount}`)
assert(legs[2].amount === 40, `40% => ${legs[2].amount}`)
assert(
  Math.round(legs.reduce((s, l) => s + l.amount, 0) * 100) === 10000,
  'sum must be 100.00',
)

const odd = distributeAmount(10, [
  { account_id: 'a', percentage: 33.33 },
  { account_id: 'b', percentage: 33.33 },
  { account_id: 'c', percentage: 33.34 },
])
const oddSum = Math.round(odd.reduce((s, l) => s + l.amount, 0) * 100)
assert(oddSum === 1000, `odd cents sum ${oddSum} != 1000`)

const single = distributeAmount(25, [{ account_id: 'x', percentage: 100 }])
assert(single.length === 1 && single[0].amount === 25, '100% single')

console.log('verify-template-splits: OK')
