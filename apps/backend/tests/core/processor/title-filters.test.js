// FILE: tests/core/processor/title-filters.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSpamOrIrrelevant, isTechRole } from '../../../src/core/processor/filters.js';

const isKept = (title) => isTechRole(title) && !isSpamOrIrrelevant(title);

test('tech leads, architects, apprentices and working students are kept', () => {
  for (const title of ['Tech Lead', 'Technical Lead - Payments', 'Solutions Architect', 'Solution Architect',
    'Software Engineering Apprentice', 'Data Analyst Apprenticeship', 'Working Student Software Development']) {
    assert.equal(isKept(title), true, title);
  }
});

test('short keywords count as whole words only', () => {
  for (const title of ['SDE2', 'SDE-1', 'NodeJS Developer', 'Partner, APIs', 'Go Developer', 'QA Lead', 'SAP Consultant', '.NET Lead', 'Design Interns', 'Marketing Internship']) {
    assert.equal(isKept(title), true, title);
  }
  for (const title of ['Account Executive, Enterprise', 'Director, Trust & Safety', 'Store Clerk, Chicago Downtown', 'Sales Agent (Miami International Airport)', 'Cashier']) {
    assert.equal(isKept(title), false, title);
  }
});
