const meetingDateFormatter = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Colombo",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

export function meetingToday() {
	const parts = Object.fromEntries(meetingDateFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
	return `${parts.year}-${parts.month}-${parts.day}`;
}

export function earliestMeetingEnd(start) {
	const startMs = Date.parse(`${start}Z`);
	if (!Number.isFinite(startMs)) return undefined;
	return new Date(startMs + 60_000).toISOString().slice(0, 16);
}
