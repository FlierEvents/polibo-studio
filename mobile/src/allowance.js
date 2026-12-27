// allowance.js - how many new pictures are free, and counting them. Rules only: no screen,
// no store, no React.
//
// WHAT COUNTS. A picture counts once, the first time it is saved. Saving it again after more
// painting does not, and neither do sharing, opening or deleting. A copy is a new picture.
//
// WHERE THE LIMIT IS CHECKED. Before a new picture is begun, never while saving one:
//
//      New picture --> any left? --no--> the offer
//                          |
//                         yes --> paint --> save (always works) --> count 1
//
// Checking at the save would be simpler, and terrible: someone paints for an hour and is
// then told that it cannot be kept.
export const FREE = 30;

// COUNTING BY MONTH. The obvious way is to store the last reset and one number, and to set
// the number to 0 when a new month begins. A device whose clock was wrong for a day (set to
// 2031, say) would then wait years for its next reset. So every month has its own number:
//
//      { months: { '2026-11': 30, '2026-12': 4 } }
//
// Nothing is ever reset. A new month simply has no number yet, and no number means 0.
// Someone can cheat by changing the clock. Stopping that takes a server and accounts, and
// this app has neither on purpose.
export const monthOf = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
// Day 1 of month 12 is 1 January of the next year; Date carries over by itself.
export const nextStart = date => new Date(date.getFullYear(), date.getMonth() + 1, 1);

// `read` gives the notes back (or null) and `write` keeps them. See `notes` in library.js.
export function allowance({ read, write, free = FREE, now = () => new Date() }) {
  let months = {}, pro = false, loading = null;
  const keep = () => write({ months, pro });
  const self = {
    // Asked for many times, read once. Unreadable notes start again from nothing: better to
    // give someone a few pictures too many than to lock them out.
    load: () => loading ||= Promise.resolve().then(read).then(n => { if (n && typeof n === 'object') { months = { ...n.months }; pro = n.pro === true; } }).catch(() => {}),
    look: () => { const used = months[monthOf(now())] || 0; return { free, used, pro, left: pro ? Infinity : Math.max(0, free - used), more: nextStart(now()) }; },
    spend: async () => { await self.load(); const m = monthOf(now()); months[m] = (months[m] || 0) + 1; await keep(); },
    // Remembered, so that Pro works without a network. shop.js says when it starts and ends.
    setPro: async on => { await self.load(); if (on === pro) return; pro = on; await keep(); }
  };
  return self;
}
