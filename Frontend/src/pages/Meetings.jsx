import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CalendarDays, Check, ChevronDown, Clock3, LoaderCircle, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";

import { createMeeting, deleteMeeting, getMeetingOptions, listMeetings, updateMeeting } from "../api/meetingApi";
import { useAuth } from "../context/AuthContext";
import { earliestMeetingEnd, meetingToday } from "../utils/dateUtils";
import { canManageOperations } from "../utils/rolePermissions";
import SmoothReveal from "../components/SmoothReveal";

const emptyForm = {
	meeting_title: "",
	start_datetime: "",
	end_datetime: "",
	meeting_room_id: "",
	meeting_minutes: "",
	attendee_user_ids: [],
};

function formFromMeeting(meeting) {
	return {
		id: meeting.id,
		meeting_title: meeting.meeting_title,
		start_datetime: meeting.start_datetime?.slice(0, 16) || "",
		end_datetime: meeting.end_datetime?.slice(0, 16) || "",
		meeting_room_id: meeting.meeting_room_id || "",
		attendee_user_ids: meeting.attendee_user_ids || [],
		meeting_minutes: meeting.meeting_minutes || "",
	};
}

function InternDropdown({ interns, selectedIds, onChange }) {
	const [query, setQuery] = useState("");
	const selected = interns.filter((intern) => selectedIds.includes(intern.id));
	const filteredInterns = interns.filter((intern) => `${intern.name} ${intern.email}`.toLowerCase().includes(query.trim().toLowerCase()));
	return <details className="group relative"><summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-[#0871c6] hover:bg-white [&::-webkit-details-marker]:hidden"><Users size={18} className="shrink-0 text-[#0871c6]" /><div className="min-w-0 flex-1"><span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Add interns</span><span className="mt-1 block truncate text-sm font-semibold text-slate-700">{selected.length ? selected.map((intern) => intern.name).join(", ") : "Choose assigned interns"}</span></div><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-slate-400 shadow-sm transition group-open:rotate-180"><ChevronDown size={16} /></span></summary><div className="absolute z-20 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10"><label className="mb-2 flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-blue-300 focus-within:bg-white"><Search size={15} /><input className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type an intern name or email" aria-label="Search assigned interns" /></label><div className="max-h-56 overflow-y-auto">{filteredInterns.length ? filteredInterns.map((intern) => <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 transition hover:bg-blue-50" key={intern.id}><input className="h-4 w-4 accent-[#0871c6]" type="checkbox" checked={selectedIds.includes(intern.id)} onChange={() => onChange(intern.id)} /><span className="min-w-0"><span className="block truncate font-semibold">{intern.name}</span><span className="block truncate text-xs text-slate-400">{intern.email}</span></span></label>) : <p className="px-3 py-5 text-center text-sm text-slate-400">{interns.length ? "No interns match your search." : "No interns are assigned to you."}</p>}</div></div></details>;
}

function MeetingForm({ initialValues, originalMeeting, meetings, options, loading, submitting, error, onSubmit, onClose }) {
	const [form, setForm] = useState(initialValues);
	const [dateError, setDateError] = useState("");
	const startMin = `${meetingToday()}T00:00`;
	const endMin = earliestMeetingEnd(form.start_datetime);

	function update(field) {
		return (event) => {
			const { value } = event.target;
			if (field === "start_datetime" || field === "end_datetime") setDateError("");
			setForm((current) => ({
				...current,
				[field]: value,
				...(field === "start_datetime" && value >= current.end_datetime ? { end_datetime: "" } : {}),
			}));
		};
	}
	const toggleAttendee = (id) => setForm((current) => ({
		...current,
		attendee_user_ids: current.attendee_user_ids.includes(id)
			? current.attendee_user_ids.filter((value) => value !== id)
			: [...current.attendee_user_ids, id],
	}));
	const internAttendees = options.attendees.filter((attendee) => attendee.role === "intern");
	const roomIsBooked = (roomId) => Boolean(form.start_datetime && form.end_datetime && meetings.some((meeting) => meeting.id !== initialValues.id && meeting.meeting_room_id === roomId && new Date(meeting.start_datetime) < new Date(form.end_datetime) && new Date(meeting.end_datetime) > new Date(form.start_datetime)));

	function clearOutOfRange(event) {
		const { name, value, validity } = event.currentTarget;
		if (!validity.rangeUnderflow || (originalMeeting && value === initialValues[name])) return;
		setForm((current) => ({ ...current, [name]: "" }));
		setDateError(name === "start_datetime" ? "Choose a start date of today or later." : "Choose an end time after the start time.");
	}

	function submit(event) {
		event.preventDefault();
		if (loading || submitting) return;
		const { meeting_title: title, start_datetime: start, end_datetime: end } = event.currentTarget.elements;
		if (!title.reportValidity()) return;
		const keepingStart = originalMeeting && start.value === initialValues.start_datetime;
		if (!start.value || (!keepingStart && start.value < `${meetingToday()}T00:00`)) {
			setDateError("Choose a start date of today or later.");
			start.focus();
			return;
		}
		const startDatetime = keepingStart ? originalMeeting.start_datetime : start.value;
		const endDatetime = originalMeeting && end.value === initialValues.end_datetime ? originalMeeting.end_datetime : end.value;
		if (!end.value || Date.parse(`${endDatetime}Z`) <= Date.parse(`${startDatetime}Z`)) {
			setDateError("Choose an end time after the start time.");
			end.focus();
			return;
		}

		const { id, ...payload } = form;
		onSubmit({
			...payload,
			start_datetime: startDatetime,
			end_datetime: endDatetime,
			meeting_room_id: form.meeting_room_id ? Number(form.meeting_room_id) : null,
			attendee_user_ids: form.attendee_user_ids.map(Number),
		});
	}

	return (
		<form className="content-card space-y-5" onSubmit={submit} noValidate>
			<div className="flex items-center justify-between"><div><p className="eyebrow text-[#0871c6]">Calendar workspace</p><h3 className="section-title">{initialValues.id ? "Edit meeting" : "Create meeting"}</h3></div><button type="button" className="icon-button" onClick={onClose} disabled={submitting} aria-label="Close form"><X size={18} /></button></div>
			<div className="grid gap-4 sm:grid-cols-2">
				<label className="field-label sm:col-span-2">Meeting title<input className="field-input" name="meeting_title" value={form.meeting_title} onChange={update("meeting_title")} required maxLength={255} /></label>
				<label className="field-label">Start<input className="field-input" name="start_datetime" type="datetime-local" min={startMin} value={form.start_datetime} onChange={update("start_datetime")} onBlur={clearOutOfRange} required /></label>
				<label className="field-label">End<input className="field-input disabled:opacity-60" name="end_datetime" type="datetime-local" min={endMin} value={form.end_datetime} onChange={update("end_datetime")} onBlur={clearOutOfRange} disabled={!endMin} required /></label>
				<label className="field-label sm:col-span-2">Meeting room<select className="field-input" value={form.meeting_room_id} onChange={update("meeting_room_id")}><option value="">No room selected</option>{options.rooms.map((room) => { const booked = roomIsBooked(room.id); return <option key={room.id} value={room.id} disabled={booked}>{room.room_name}{room.location ? ` - ${room.location}` : ""}{booked ? " - Booked" : ""}</option>; })}</select>{form.start_datetime && form.end_datetime && <span className="mt-1 block text-xs font-semibold text-slate-400">Rooms booked during this time are unavailable.</span>}</label>
			</div>
			<fieldset>
				<legend className="field-label">Attendees(Optional Field)</legend>
				<div className="mt-2"><InternDropdown interns={internAttendees} selectedIds={form.attendee_user_ids} onChange={toggleAttendee} /></div>
			</fieldset>
			<label className="field-label">Meeting minutes<textarea className="field-input min-h-24 resize-y" value={form.meeting_minutes} onChange={update("meeting_minutes")} placeholder="Add notes or decisions after the meeting" /></label>
			{(dateError || error) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{dateError || error}</p>}
			<button type="submit" className="primary-button w-full justify-center" disabled={loading || submitting}>{submitting ? <LoaderCircle className="animate-spin" size={17} /> : <Check size={17} />} {submitting ? "Saving..." : "Save meeting"}</button>
		</form>
	);
}

function MeetingCard({ meeting, options, canManage, submitting, onEdit, onDelete }) {
	const roomName = options.rooms.find((room) => room.id === meeting.meeting_room_id)?.room_name;

	return (
		<article className="rounded-2xl border border-slate-100 bg-white p-5 transition hover:border-blue-100">
			<div className="flex flex-wrap items-start gap-4">
				<div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#e5f3ff] text-[#0769ba]"><CalendarDays size={19} /></div>
				<div className="min-w-0 flex-1">
					<h3 className="text-sm font-extrabold text-slate-800">{meeting.meeting_title}</h3>
					{meeting.meeting_room_id && <p className="mt-1 text-xs text-slate-400">{roomName || "Room selected"}</p>}
				</div>
				{canManage && (
					<div className="flex gap-2">
						<button className="icon-button" onClick={() => onEdit(meeting)} disabled={submitting} aria-label="Edit meeting"><Pencil size={16} /></button>
						<button className="icon-button hover:border-red-200 hover:bg-red-50 hover:text-red-600" onClick={() => onDelete(meeting)} disabled={submitting} aria-label="Delete meeting"><Trash2 size={16} /></button>
					</div>
				)}
			</div>
			<div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 sm:grid-cols-2">
				<span className="flex items-center gap-2"><Clock3 size={14} />{new Date(meeting.start_datetime).toLocaleString()}</span>
				<span className="flex items-center gap-2"><Users size={14} />{meeting.accepted_attendee_count || 0} accepted attendees</span>
			</div>
		</article>
	);
}

function DeleteMeetingDialog({ meeting, deleting, onCancel, onConfirm }) {
	useEffect(() => {
		if (!meeting) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape" && !deleting) onCancel();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [meeting, deleting, onCancel]);

	if (!meeting) return null;
	return (
		<div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 px-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) onCancel(); }}>
			<section className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/25 sm:p-7" role="dialog" aria-modal="true" aria-labelledby="delete-meeting-title" aria-describedby="delete-meeting-description">
				<div className="flex items-start gap-4">
					<span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle size={22} /></span>
					<div className="min-w-0 flex-1"><p className="eyebrow text-red-600">Confirm deletion</p><h3 id="delete-meeting-title" className="mt-1 text-xl font-black text-[#10233f]">Delete meeting?</h3><p id="delete-meeting-description" className="mt-2 text-sm leading-6 text-slate-500">Are you sure you want to delete <strong className="text-slate-700">{meeting.meeting_title}</strong>? This action cannot be undone.</p></div>
				</div>
				<div className="mt-7 flex justify-end gap-3">
					<button type="button" className="secondary-button" onClick={onCancel} disabled={deleting} autoFocus>Cancel</button>
					<button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-60" onClick={onConfirm} disabled={deleting}>{deleting ? <LoaderCircle className="animate-spin" size={17} /> : <Trash2 size={17} />}{deleting ? "Deleting..." : "Delete meeting"}</button>
				</div>
			</section>
		</div>
	);
}

export default function Meetings() {
	const { user } = useAuth();
	const [searchParams, setSearchParams] = useSearchParams();
	const canManage = canManageOperations(user?.role);
	const [meetings, setMeetings] = useState([]);
	const [options, setOptions] = useState({ attendees: [], rooms: [] });
	const [form, setForm] = useState(null);
	const [formError, setFormError] = useState("");
	const [loading, setLoading] = useState(true);
	const [submitting, setSubmitting] = useState(false);
	const [meetingToDelete, setMeetingToDelete] = useState(null);
	const [deleting, setDeleting] = useState(false);
	const [error, setError] = useState("");

	async function loadData() {
		setLoading(true); setError("");
		try { const [meetingData, optionData] = await Promise.all([listMeetings(), getMeetingOptions()]); setMeetings(meetingData); setOptions(optionData); }
		catch (requestError) { setError(requestError.message); }
		finally { setLoading(false); }
	}

	useEffect(() => { loadData(); }, []);
	useEffect(() => {
		if (!canManage) return;
		if (searchParams.get("create") === "true") {
			const start = searchParams.get("start") || "";
			const end = searchParams.get("end") || "";
			const validStart = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start) && start >= `${meetingToday()}T00:00`;
			openForm({ ...emptyForm, start_datetime: validStart ? start : "", end_datetime: validStart && end > start ? end : "" });
			setSearchParams({}, { replace: true });
			return;
		}
		const editId = searchParams.get("edit");
		if (editId && !loading) {
			const meeting = meetings.find((item) => String(item.id) === editId && item.created_by === user.id);
			if (meeting) openForm(formFromMeeting(meeting));
			else setError("This meeting is unavailable for editing.");
			setSearchParams({}, { replace: true });
		}
	}, [canManage, loading, meetings, searchParams, setSearchParams, user?.id]);

	function openForm(values) {
		setFormError("");
		setForm(values);
	}

	async function saveMeeting(payload) {
		setSubmitting(true);
		setFormError("");
		try {
			const saved = form.id ? await updateMeeting(form.id, payload) : await createMeeting(payload);
			setMeetings((current) => [...current.filter((meeting) => meeting.id !== saved.id), saved]
				.sort((first, second) => first.start_datetime.localeCompare(second.start_datetime)));
			setForm(null);
		} catch (requestError) {
			setFormError(requestError.message);
		} finally {
			setSubmitting(false);
		}
	}

	async function removeMeeting() {
		if (!meetingToDelete) return;
		setDeleting(true); setError("");
		try { await deleteMeeting(meetingToDelete.id); setMeetingToDelete(null); await loadData(); }
		catch (requestError) { setError(requestError.message); }
		finally { setDeleting(false); }
	}

	function renderForm(originalMeeting) {
		return (
			<SmoothReveal revealKey={form}>
				<MeetingForm
					key={form.id || "new-meeting"}
					initialValues={form}
					originalMeeting={originalMeeting}
					meetings={meetings}
					options={options}
					loading={loading}
					submitting={submitting}
					error={formError}
					onSubmit={saveMeeting}
					onClose={() => setForm(null)}
				/>
			</SmoothReveal>
		);
	}

	return (
		<div className="space-y-7">
			<DeleteMeetingDialog meeting={meetingToDelete} deleting={deleting} onCancel={() => setMeetingToDelete(null)} onConfirm={removeMeeting} />
			<section className="subpage-hero">
				<div className="relative z-10 max-w-xl">
					<p className="eyebrow text-[#199d1c]">Calendar workspace</p>
					<h2 className="mt-2 text-4xl font-black tracking-[-0.04em] text-[#10233f]">Meetings</h2>
					<p className="mt-3 max-w-lg text-sm leading-6 text-slate-500">Coordinate attendees, rooms and follow-up in one place.</p>
					{canManage && <button className="primary-button mt-6" onClick={() => openForm({ ...emptyForm })} disabled={submitting}><Plus size={17} /> Create meeting</button>}
				</div>
				<div className="subpage-ring" />
			</section>
			{canManage && form && !form.id && renderForm()}
			{error && (
				<div role="alert" className="flex items-center justify-between rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
					<span>{error}</span>
					<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button>
				</div>
			)}
			<section className="content-card">
				<div className="mb-5">
					<p className="eyebrow text-[#0871c6]">Live data</p>
					<h3 className="section-title">All meetings <span className="ml-2 text-sm font-bold text-slate-400">{meetings.length}</span></h3>
				</div>
				{loading ? (
					<div className="flex items-center justify-center gap-2 py-14 text-sm font-semibold text-slate-400">
						<LoaderCircle className="animate-spin" size={18} /> Loading meetings...
					</div>
				) : meetings.length ? (
					<div className="space-y-3">
						{meetings.map((meeting) => (
							<div key={meeting.id} className="space-y-3">
								<MeetingCard
									meeting={meeting}
									options={options}
									canManage={canManage && meeting.created_by === user.id}
									submitting={submitting}
									onEdit={(item) => openForm(formFromMeeting(item))}
									onDelete={setMeetingToDelete}
								/>
								{canManage && form?.id === meeting.id && renderForm(meeting)}
							</div>
						))}
					</div>
				) : (
					<div className="py-14 text-center">
						<CalendarDays className="mx-auto text-slate-300" size={36} />
						<p className="mt-3 text-sm font-extrabold text-slate-600">No meetings yet</p>
						<p className="mt-1 text-sm text-slate-400">Create the first meeting to coordinate your workspace.</p>
					</div>
				)}
			</section>
		</div>
	);
}
