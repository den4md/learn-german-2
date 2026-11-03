// Reuse one formatter when grouping many assessment timestamps.
export function createStudyDateFormatter(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
    timeZone: timeZone === 'auto' ? undefined : timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
  })
  return (timestamp: string | number): string => {
    const parts = formatter.formatToParts(new Date(timestamp))
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)!.value
    return `${part('year')}-${part('month')}-${part('day')}`
  }
}

export function nextStudyDayAt(timestamp: string, timeZone: string): number {
  const dateAt = createStudyDateFormatter(timeZone)
  const today = dateAt(timestamp)
  let before = Date.parse(timestamp)
  let after = before + 48 * 60 * 60 * 1000
  // Search for the next date boundary, including shortened/extended DST days.
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2)
    if (dateAt(middle) === today) before = middle
    else after = middle
  }
  return after
}
