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
        note: 'Canopy 1.4 · Bookings can touch but never overlap.',
        why: {
          observation: 'Our calendar leaves the window seat empty for five minutes between bookings.',
          experiment: 'Try a 10:00 handoff on a copy of today’s calendar.',
          keep: 'Keep the gap if people need time to pack up.',
        },
        idea: 'Marmalade naps until 10. Maya can book the seat at 10:00. A 9:59 start still overlaps.',
        followUp: {
          question: 'What if two people book at 10?',
          answer:
            'I’d try both at once. We should see one confirmation and one invitation to join the waiting list.',
        },
        proposal:
          'Allow back-to-back bookings. Keep Marmalade’s seat until 10. Try booking Maya at 9:59, then at 10:00. Only the second booking should work.',
      },
      {
        tag: '1.3',
        published: earlier,
        at: earlier,
        unread: true,
        summary: 'Cancellations can now wake up a waiting list.',
        note: 'Canopy 1.3 · One cancellation opens one seat.',
        why: {
          observation: 'Maya checks the waiting list by hand when a seat opens up.',
          experiment: 'Cancel one sample booking twice and count the offers.',
          keep: 'Keep the manual check if anyone gets two offers or loses a turn.',
        },
        idea: 'Maya’s first in line. If a seat opens up, I’d send her a single offer, even if we hear about it twice.',
        followUp: {
          question: 'What if Maya passes?',
          answer:
            'I’d offer it to the next person in line. Even if Maya taps “Pass” twice, nobody should lose their turn.',
        },
        proposal:
          'Offer a freed seat to the first person waiting. Repeat the same cancellation twice. Only that person should receive a single offer.',
      },
    ],
  }
}
