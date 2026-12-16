// Same rules as the web form: frontend/src/components/pages/dashboard/reports/clientReportForm.mjs
/** Rules of the client's weekly report form, driven by the settings the coach saved. */
export const REPORT_SECTIONS = ['diet', 'training', 'measurements', 'photos'];
export const MEASURE_FIELDS = ['weight', 'waist', 'chest', 'hips', 'arms', 'thighs'];
export const PHOTO_FIELDS = ['front', 'back', 'right', 'left'];
/** Without saved settings these stay hidden, as in the coach's settings page. */
const OFF_BY_DEFAULT = new Set(['hips', 'arms', 'thighs', 'left', 'right']);

const pad = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Monday of the current week. */
export function currentWeekStart(now = new Date()) {
	const d = new Date(now);
	d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
	return isoDate(d);
}

export const sectionOn = (config, section) => config?.sections?.[section]?.enabled !== false;

export function fieldOn(config, section, key) {
	if (!sectionOn(config, section)) return false;
	const field = config?.sections?.[section]?.fields?.[key];
	return field ? field.enabled !== false && !field.removed : !OFF_BY_DEFAULT.has(key);
}

/** Cardio adherence was always required; it stays so until the coach unticks it. */
export function fieldRequired(config, section, key) {
	if (!fieldOn(config, section, key)) return false;
	return config?.sections?.[section]?.fields?.[key]?.required ?? key === 'cardioAdherence';
}

/** The coach's order of a section or custom group; unknown ones go last. */
export function sectionOrder(config, id) {
	const order = Array.isArray(config?.groupOrder) ? config.groupOrder : REPORT_SECTIONS;
	const i = order.indexOf(id);
	return i < 0 ? order.length + 1 : i;
}

/** Every custom question the client can see, with the key its answer is saved under. */
export function customFields(config) {
	const out = [];
	for (const section of REPORT_SECTIONS) {
		if (!sectionOn(config, section)) continue;
		for (const field of config?.sections?.[section]?.customFields || []) if (field?.enabled !== false) out.push({ key: `${section}_${field.id}`, section, field });
	}
	for (const group of config?.customGroups || []) {
		if (group?.enabled === false) continue;
		for (const field of group?.fields || []) if (field?.enabled !== false) out.push({ key: `grp_${group.id}_${field.id}`, section: group.id, field });
	}
	return out;
}

const blank = v => v === undefined || v === null || String(v).trim() === '';

/** The answers to send: only visible questions, and an untouched switch counts as "no". */
export function cleanAnswers(config, answers) {
	const out = {};
	for (const { key, field } of customFields(config)) {
		const value = field.type === 'boolean' ? Boolean(answers?.[key]) : answers?.[key];
		if (!blank(value)) out[key] = value;
	}
	return Object.keys(out).length ? out : null;
}

/**
 * Required questions without an answer: [{ section, key }] for built-in ones, [{ section, label }] for custom ones.
 * Switches are never missing: off means "no".
 */
export function missingRequired(config, { cardio, wantSpecific, sleepHours, programNotes, measurements, photos, answers }) {
	const missing = [];
	const need = (section, key, value) => { if (fieldRequired(config, section, key) && blank(value)) missing.push({ section, key }); };
	need('training', 'cardioAdherence', Number(cardio) >= 1 ? cardio : '');
	need('diet', 'wantSpecific', wantSpecific);
	need('training', 'sleepHours', sleepHours);
	need('training', 'programNotes', programNotes);
	for (const key of MEASURE_FIELDS) need('measurements', key, measurements?.[key]);
	for (const key of PHOTO_FIELDS) need('photos', key, photos?.[key] ? '1' : '');
	for (const { key, section, field } of customFields(config)) {
		if (field.required && field.type !== 'boolean' && blank(answers?.[key])) missing.push({ section, label: field.label || '' });
	}
	return missing;
}

/** Number from a phone keypad: Arabic digits and a comma decimal included. Empty or invalid gives null. */
/** Without the blanks. The profile keeps one row a day and writes over it, so a blank would erase what is there. */
export const filledOnly = sizes => Object.fromEntries(Object.entries(sizes).filter(([, v]) => v !== null && v !== undefined && v !== ''));

export function toNumber(value) {
	const text = String(value ?? '').trim()
		.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660)
		.replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06f0)
		.replace(/[٫,]/g, '.');
	const n = Number(text);
	return text && Number.isFinite(n) ? n : null;
}

/** Text key of each built-in question, for the "please answer" message. */
export const FIELD_TEXT = {
	cardioAdherence: 'weeklyReport.cardioAdherence',
	wantSpecific: 'weeklyReport.diet.wantSpecific',
	sleepHours: 'weeklyReport.training.sleepHours',
	programNotes: 'weeklyReport.training.programNotes',
	...Object.fromEntries(MEASURE_FIELDS.map(k => [k, `weeklyReport.measurements.${k}`])),
	...Object.fromEntries(PHOTO_FIELDS.map(k => [k, `weeklyReport.photos.${k}`])),
};

/** Where a weekly report notification leads: the coach's note, or the form. Null for any other notification. */
export function reportTarget(data) {
	const type = String(data?.type || '');
	if (type === 'weekly_report_feedback') return { screen: 'WeeklyReport', report: { tab: 'history', id: data.reportId || null } };
	if (type === 'weekly_report_request' || type === 'weekly_report_reminder') return { screen: 'WeeklyReport', report: { tab: 'new', id: null } };
	return null;
}
