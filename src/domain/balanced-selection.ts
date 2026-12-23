import type { ResolvedVocabularyItemData } from './vocabulary'
import type { VocabularyItemId } from './identifiers'

export const balancedStates = ['new', 'learning', 'known'] as const
export type BalancedState = typeof balancedStates[number]
export type BalancedMix = Record<BalancedState, number>
export const defaultBalancedMix: BalancedMix = { new: 20, learning: 60, known: 20 }

export function validBalancedMix(mix: BalancedMix): boolean {
  return balancedStates.every((state) => Number.isSafeInteger(mix[state]) && mix[state] >= 0 && mix[state] <= 100) && balancedStates.some((state) => mix[state] > 0)
}

// Capacity-aware largest remainders. Empty pools redistribute only to groups
// the user enabled; a zero share never becomes an implicit fallback.
export function balancedQuotas(capacity: BalancedMix, mix: BalancedMix, requested: number): BalancedMix {
  if (!validBalancedMix(mix)) throw new Error('Choose at least one positive Daily mix share.')
  const result: BalancedMix = { new: 0, learning: 0, known: 0 }
  let available = balancedStates.filter((state) => mix[state] > 0 && capacity[state] > 0)
  let remaining = Math.min(requested, available.reduce((sum, state) => sum + capacity[state], 0))
  while (remaining > 0 && available.length > 0) {
    const totalWeight = available.reduce((sum, state) => sum + mix[state], 0)
    const saturated = available.filter((state) => capacity[state] < remaining * mix[state] / totalWeight)
    if (saturated.length > 0) {
      for (const state of saturated) { result[state] = capacity[state]; remaining -= capacity[state] }
      available = available.filter((state) => !saturated.includes(state))
      continue
    }
    const ideal = available.map((state) => ({ state, share: remaining * mix[state] / totalWeight }))
    for (const { state, share } of ideal) result[state] = Math.floor(share)
    let remainder = remaining - ideal.reduce((sum, { share }) => sum + Math.floor(share), 0)
    for (const { state } of ideal.sort((a, b) => (b.share % 1) - (a.share % 1))) {
      if (remainder-- <= 0) break
      result[state]++
    }
    break
  }
  return result
}

// The Session consumes only the first page. Remaining eligible IDs are used
// to calculate the Unlimited total. The next page is selected from fresh data.
export function selectOrderedMix(items: ResolvedVocabularyItemData[], mix: BalancedMix, pageSize: number): VocabularyItemId[] {
  const capacity: BalancedMix = { new: 0, learning: 0, known: 0 }
  for (const { wordState } of items) {
    if (wordState !== 'excluded') capacity[wordState]++
  }
  const slots = balancedQuotas(capacity, mix, pageSize)
  const page: VocabularyItemId[] = []
  const remaining: VocabularyItemId[] = []
  for (const { id, wordState } of items) {
    if (wordState === 'excluded' || !mix[wordState]) continue
    if (slots[wordState] > 0) {
      page.push(id)
      slots[wordState]--
    } else {
      remaining.push(id)
    }
  }
  return page.concat(remaining)
}

export function selectBalancedVocabulary(items: ResolvedVocabularyItemData[], mix: BalancedMix, pageSize: number, random: () => number = Math.random): VocabularyItemId[] {
  const pools = Object.fromEntries(balancedStates.map((state) => [state, items.filter((item) => item.wordState === state).map((item) => ({
    id: item.id,
    // Exponential race: smaller Learning scores have larger sampling weights.
    key: -Math.log1p(-Math.min(1 - Number.EPSILON, Math.max(0, random()))) * (state === 'learning' ? 1 + Math.max(0, item.learningScore) : 1),
  })).sort((left, right) => left.key - right.key).map((item) => item.id)])) as Record<BalancedState, VocabularyItemId[]>
  const offset: BalancedMix = { new: 0, learning: 0, known: 0 }
  const result: VocabularyItemId[] = []
  while (true) {
    const capacity = Object.fromEntries(balancedStates.map((state) => [state, pools[state].length - offset[state]])) as BalancedMix
    const quotas = balancedQuotas(capacity, mix, pageSize)
    const page = balancedStates.flatMap((state) => { const selected = pools[state].slice(offset[state], offset[state] + quotas[state]); offset[state] += selected.length; return selected })
    if (page.length === 0) return result
    for (let index = page.length - 1; index > 0; index--) { const other = Math.min(index, Math.floor(Math.max(0, random()) * (index + 1))); [page[index], page[other]] = [page[other]!, page[index]!] }
    result.push(...page)
  }
}
