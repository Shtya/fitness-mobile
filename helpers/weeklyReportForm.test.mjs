import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanAnswers, fieldOn, filledOnly, missingRequired, reportTarget, sectionOrder, toNumber } from './weeklyReportForm.js';

const config = {
	groupOrder: ['photos', 'g1', 'diet'],
	sections: {
		diet: { fields: { wantSpecific: { enabled: true, required: true } }, customFields: [{ id: 'a', type: 'text', label: 'Water', required: true }] },
		training: { enabled: false, fields: { cardioAdherence: { enabled: true, required: true } } },
		photos: { fields: { front: { enabled: true, required: true } } },
	},
	customGroups: [{ id: 'g1', fields: [{ id: 'b', type: 'boolean', required: true }] }],
};

test('asks only for visible required questions', () => {
	assert.deepEqual(missingRequired(config, {}), [{ section: 'diet', key: 'wantSpecific' }, { section: 'photos', key: 'front' }, { section: 'diet', label: 'Water' }]);
	assert.deepEqual(missingRequired({}, { cardio: 4 }), []);
	assert.equal(fieldOn({}, 'measurements', 'arms'), false);
});

test('keeps the coach order and sends untouched switches as no', () => {
	assert.ok(sectionOrder(config, 'photos') < sectionOrder(config, 'g1') && sectionOrder(config, 'diet') < sectionOrder(config, 'training'));
	assert.deepEqual(cleanAnswers(config, {}), { grp_g1_b: false });
});

test('reads numbers from any keypad', () => {
	assert.deepEqual(['٨٠٫٥', '80,5', '80.5', '', 'x', null].map(toNumber), [80.5, 80.5, 80.5, null, null, null]);
});

test('a tapped notification opens the right place', () => {
	assert.deepEqual(reportTarget({ type: 'weekly_report_feedback', reportId: 'r1' }), { screen: 'WeeklyReport', report: { tab: 'history', id: 'r1' } });
	assert.equal(reportTarget({ type: 'weekly_report_reminder' }).report.tab, 'new');
	assert.equal(reportTarget({ type: 'reminder' }), null);
	assert.equal(reportTarget(undefined), null);
});

test('a blank size is left out, so it never erases what the profile has for that day', () => {
  assert.deepEqual(filledOnly({ date: '2026-12-16', weight: 70, waist: null, chest: '', hips: 0 }), { date: '2026-12-16', weight: 70, hips: 0 });
});
