// Event reminders: every confirmed volunteer of an event happening today or
// tomorrow (Pakistan time) gets an "event_reminder" notification. Anyone who
// already has a notification for that event whose title starts with
// "Reminder" is skipped, so pressing the button twice doesn't send twice.
const TIME_ZONE = 'Asia/Karachi';

// YYYY-MM-DD in Pakistan time, `addDays` from now.
function localDate(addDays = 0, now = new Date()) {
  const d = new Date(now.getTime() + addDays * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

function reminderText(event, today) {
  const when = event.event_date === today ? 'today' : 'tomorrow';
  return {
    title: `Reminder: ${event.title} is ${when}`,
    body: `You're confirmed as a volunteer for ${event.title} ${when}${event.location ? ` at ${event.location}` : ''}. Thank you!`,
  };
}

// deps: { events, volunteers, notifications, users, notify } (repositories + notify)
async function sendEventReminders(deps, now = new Date()) {
  const today = localDate(0, now);
  const tomorrow = localDate(1, now);
  const upcoming = await deps.events.listBetween(today, tomorrow);

  let sent = 0;
  const details = [];
  for (const event of upcoming) {
    const regs = (await deps.volunteers.listByEvent(event.id)).filter((r) => r.status === 'confirmed');
    if (!regs.length) continue;
    const donorIds = regs.map((r) => r.donor_id);
    const already = await deps.notifications.donorsWithReminder(event.id, donorIds);
    const userByDonor = await deps.users.userIdsForDonors(donorIds.filter((id) => !already.has(id)));
    const { title, body } = reminderText(event, today);

    let count = 0;
    for (const donorId of donorIds) {
      if (already.has(donorId) || !userByDonor[donorId]) continue;
      await deps.notify(userByDonor[donorId], 'event_reminder', title, body, { event_id: event.id });
      count++;
    }
    sent += count;
    details.push({ event_id: event.id, title: event.title, event_date: event.event_date, sent: count, skipped: already.size });
  }
  return { sent, events: details };
}

module.exports = { sendEventReminders, localDate, reminderText };
