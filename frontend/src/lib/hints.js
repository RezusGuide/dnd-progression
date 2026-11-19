// Cat hints that were closed with «Понятно» stay closed: one key per hint
// in localStorage. Storage can be missing or throw (private mode, blocked
// site data): then a hint is closed for this page view only.

const PREFIX = 'sunny:hint:'

export function isHintDismissed(id, storage = globalThis.localStorage) {
    try {
        return storage?.getItem(PREFIX + id) === '1'
    } catch {
        return false
    }
}

export function dismissHint(id, storage = globalThis.localStorage) {
    try {
        storage?.setItem(PREFIX + id, '1')
    } catch { /* not remembered, closed for now */ }
}
