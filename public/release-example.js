// Only loaded by the public #iris route. No network or project access.
export function exampleWatch(now = Date.now()) {
  const previous = new Date(now)
  previous.setDate(previous.getDate() - 2)
  const earlier = previous.getTime()
  return {
    items: [
      {
        tag: '1.4',
        published: now,
        at: now,
        unread: true,
        summary: 'Two people can now share the window seat at different times.',
        note: 'Canopy 1.4 · Adjacent bookings can share a boundary. Overlaps are still blocked.',
        idea: 'Marmalade can nap until 10. Maya can book the seat from 10 onward. I’d ask the team to check both 9:59 and 10:00.',
      },
      {
        tag: '1.3',
        published: earlier,
        at: earlier,
        unread: true,
        summary: 'Cancellations can now wake up a waiting list.',
        note: 'Canopy 1.3 · A cancelled reservation emits one vacancy event.',
        idea: 'We could offer a free seat to the next person in line. I’d check that a repeated cancellation never offers it twice.',
      },
    ],
  }
}
