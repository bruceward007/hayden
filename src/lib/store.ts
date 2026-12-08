/** Storage that never throws (private browsing or sandboxed frames can block it). */
function wrap(get: () => Storage) {
  return {
    get(k: string): string | null { try { return get().getItem(k) } catch { return null } },
    set(k: string, v: string) { try { get().setItem(k, v) } catch { /* ignore */ } },
    del(k: string) { try { get().removeItem(k) } catch { /* ignore */ } },
  }
}
export const local = wrap(() => localStorage)
export const session = wrap(() => sessionStorage)
